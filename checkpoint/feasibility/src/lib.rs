use std::cell::RefCell;

#[cfg(any(feature = "owner", feature = "contributor"))]
use rand::rngs::StdRng;
#[cfg(feature = "owner")]
use primus_bfv::BfvClient;
#[cfg(feature = "evaluator")]
use primus_bfv::evaluation::BfvEvaluator;
use primus_bfv::{BfvContext, BfvParameters, ErrorDistribution, SecretKeyDistr};
use primus_glwe_rns::persistence::PublicObjectLimits;
use primus_modulus::BarrettModulus;
use primus_shape::PolyLength;

const WIDTH: usize = 32;
const MAX_IO: usize = 8_192;
const LIMITS: PublicObjectLimits = PublicObjectLimits {
    max_bytes: 2_048,
    max_poly_length: WIDTH,
    max_moduli: 2,
    max_words: 32_768,
    max_gaussian_standard_deviation: 1.0,
};

thread_local! {
    static PACKET: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    #[cfg(feature = "owner")]
    static OWNER: RefCell<Option<BfvClient<'static>>> = const { RefCell::new(None) };
}

fn fixture_context() -> BfvContext {
    let parameters = BfvParameters::try_coefficients(
        PolyLength::new(WIDTH),
        BarrettModulus::new(65_537),
        &[1_125_899_906_826_241, 1_125_899_906_629_633].map(BarrettModulus::new),
        SecretKeyDistr::SparseTernary,
        ErrorDistribution::Gaussian { standard_deviation: 0.849 },
    )
    .expect("Farethread functional fixture");
    BfvContext::try_new(parameters).expect("fixture context")
}

#[cfg(any(feature = "contributor", feature = "evaluator"))]
fn import_context(bytes: &[u8]) -> Option<BfvContext> {
    if fixture_context().public_bytes() != bytes {
        return None;
    }
    BfvContext::from_public_bytes(bytes, LIMITS).ok()
}

#[link(wasm_import_module = "gas_gate")]
unsafe extern "C" {
    fn random_fill(pointer: *mut u8, length: usize);
}

#[unsafe(no_mangle)]
unsafe extern "Rust" fn __getrandom_v03_custom(
    pointer: *mut u8,
    length: usize,
) -> Result<(), getrandom::Error> {
    // The imported browser function fills the requested WebAssembly memory range.
    unsafe { random_fill(pointer, length) };
    Ok(())
}

#[unsafe(no_mangle)]
pub extern "C" fn reserve(length: u32) -> u32 {
    if length as usize > MAX_IO {
        return 0;
    }
    PACKET.with_borrow_mut(|packet| {
        packet.resize(length as usize, 0);
        packet.as_mut_ptr() as u32
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn packet_pointer() -> u32 {
    PACKET.with_borrow(|packet| packet.as_ptr() as u32)
}

#[unsafe(no_mangle)]
pub extern "C" fn packet_length() -> u32 {
    PACKET.with_borrow(|packet| packet.len() as u32)
}

fn process(operation: impl FnOnce(&[u8]) -> Option<Vec<u8>>) -> u32 {
    PACKET.with_borrow_mut(|packet| match operation(packet) {
        Some(result) if result.len() <= MAX_IO => {
            *packet = result;
            1
        }
        _ => {
            packet.clear();
            0
        }
    })
}

#[cfg(feature = "owner")]
fn pack_two(first: &[u8], second: &[u8]) -> Vec<u8> {
    let mut buffer = Vec::new();
    for part in [first, second] {
        buffer.extend_from_slice(&(part.len() as u32).to_le_bytes());
        buffer.extend_from_slice(part);
    }
    buffer
}

#[cfg(any(feature = "contributor", feature = "evaluator"))]
fn split<const N: usize>(mut bytes: &[u8]) -> Option<[&[u8]; N]> {
    let mut parts = [&[][..]; N];
    for part in &mut parts {
        let (length, rest) = bytes.split_at_checked(4)?;
        let length = u32::from_le_bytes(length.try_into().ok()?) as usize;
        if length == 0 || length > LIMITS.max_bytes {
            return None;
        }
        (*part, bytes) = rest.split_at_checked(length)?;
    }
    bytes.is_empty().then_some(parts)
}

#[cfg(feature = "owner")]
#[unsafe(no_mangle)]
pub extern "C" fn setup_owner() -> u32 {
    process(|input| OWNER.with_borrow_mut(|owner| {
        if !input.is_empty() || owner.is_some() {
            return None;
        }
        // This browser instance allows one owner context for its full lifetime.
        let context = Box::leak(Box::new(fixture_context()));
        let mut rng: StdRng = rand::make_rng();
        let client = BfvClient::generate(context, &mut rng);
        let public_key = client.public_key(&mut rng);
        let public_key_bytes = context.export_public_key(&public_key).ok()?;
        *owner = Some(client);
        Some(pack_two(context.public_bytes(), &public_key_bytes))
    }))
}

#[cfg(feature = "owner")]
#[unsafe(no_mangle)]
pub extern "C" fn open_aggregate() -> u32 {
    process(|input| OWNER.with_borrow_mut(|owner| {
        let client = owner.as_mut()?;
        let ciphertext = client.context().import_ciphertext(input, LIMITS).ok()?;
        client.decrypt(&ciphertext).as_ref().iter()
            .map(|&count| u8::try_from(count).ok().filter(|&count| count <= 3))
            .collect()
    }))
}

#[cfg(feature = "contributor")]
#[unsafe(no_mangle)]
pub extern "C" fn seal_report() -> u32 {
    process(|input| {
        let [context_bytes, public_key, flags] = split(input)?;
        if flags.len() != WIDTH || flags.iter().any(|&flag| flag > 1) {
            return None;
        }
        let context = import_context(context_bytes)?;
        let public_key = context.import_public_key(public_key, LIMITS).ok()?;
        let mut plaintext = context.new_plaintext();
        for (coefficient, flag) in plaintext.as_mut().iter_mut().zip(flags) {
            *coefficient = u64::from(*flag);
        }
        let mut rng: StdRng = rand::make_rng();
        let mut encryptor = context.public_key_encryptor(&public_key).ok()?;
        let ciphertext = encryptor.encrypt_centered(&plaintext, &mut rng);
        context.export_ciphertext(&ciphertext, 0).ok()
    })
}

#[cfg(feature = "evaluator")]
#[unsafe(no_mangle)]
pub extern "C" fn pool_reports() -> u32 {
    process(|input| {
        let [context_bytes, first, second, third] = split(input)?;
        let context = import_context(context_bytes)?;
        let mut total = context.import_ciphertext(first, LIMITS).ok()?;
        let second = context.import_ciphertext(second, LIMITS).ok()?;
        let third = context.import_ciphertext(third, LIMITS).ok()?;
        let evaluator = BfvEvaluator::new(&context, 0);
        evaluator.add_assign(&mut total, &second);
        evaluator.add_assign(&mut total, &third);
        context.export_ciphertext(&total, 0).ok()
    })
}

#[cfg(feature = "evaluator")]
#[unsafe(no_mangle)]
pub extern "C" fn validate_report() -> u32 {
    process(|input| {
        let [context_bytes, ciphertext] = split(input)?;
        let context = import_context(context_bytes)?;
        context.import_ciphertext(ciphertext, LIMITS).ok()?;
        Some(Vec::new())
    })
}

