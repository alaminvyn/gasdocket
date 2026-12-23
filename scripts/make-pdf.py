"""Compose the GasDocket reviewer submission using production screenshots."""
from pathlib import Path

from reportlab.lib.colors import HexColor, Color, white
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.utils import ImageReader, simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT / "docs" / "screenshots"
OUT = ROOT / "output" / "pdf" / "GasDocket.pdf"
OUT.parent.mkdir(parents=True, exist_ok=True)
W, H = LETTER
M = 44
WIDTH = W - M * 2

FONT_ROOT = Path("/System/Library/Fonts/Supplemental")
for alias, filename, fallback in [
    ("Body", "Arial.ttf", "Helvetica"), ("Bold", "Arial Bold.ttf", "Helvetica-Bold"),
    ("Mono", "Courier New.ttf", "Courier"),
]:
    path = FONT_ROOT / filename
    if path.exists():
        pdfmetrics.registerFont(TTFont(alias, str(path)))
    else:
        pdfmetrics.registerFont(pdfmetrics.Font(alias, fallback, "WinAnsiEncoding"))

NAVY = HexColor("#111329")
INK = HexColor("#191831")
MUTED = HexColor("#535471")
LINE = HexColor("#DDDDF0")
VIOLET = HexColor("#5A3BD1")
LIGHT = HexColor("#F2F0FC")
AMBER = HexColor("#87501B")
SITE = "https://gasdocket.vercel.app/"
REPO = "https://github.com/alaminvyn/gasdocket"
PIN = "15eb8a37d10edbfc63164f2474f2ebb0bd490917"
c = canvas.Canvas(str(OUT), pagesize=LETTER)
c.setTitle("GasDocket | Confidential Gas Reconciliation")
c.setAuthor("GasDocket")
c.setSubject("Primus Builder submission and independent reviewer guide")


def box(x, top, w, h, fill, line=None, radius=0):
    c.setFillColor(fill)
    c.setStrokeColor(line or fill)
    if radius:
        c.roundRect(x, H-top-h, w, h, radius, fill=1, stroke=int(line is not None))
    else:
        c.rect(x, H-top-h, w, h, fill=1, stroke=int(line is not None))


def text(x, top, value, size=11, font="Body", color=INK):
    c.setFillColor(color)
    c.setFont(font, size)
    c.drawString(x, H-top-size, value)


def paragraph(x, top, value, w=WIDTH, size=11, leading=15, color=MUTED, font="Body"):
    for line in simpleSplit(value, font, size, w):
        text(x, top, line, size, font, color)
        top += leading
    return top


def rule(top, x=M, w=WIDTH, color=LINE):
    c.setStrokeColor(color)
    c.line(x, H-top, x+w, H-top)


def image(path, x, top, max_w, max_h):
    reader = ImageReader(str(path))
    w, h = reader.getSize()
    k = min(max_w/w, max_h/h)
    c.drawImage(reader, x, H-top-h*k, w*k, h*k, mask="auto")
    return w*k, h*k


def link(x, top, label, url, size=10, shade=VIOLET):
    text(x, top, label, size, "Bold", shade)
    w = pdfmetrics.stringWidth(label, "Bold", size)
    c.setStrokeColor(shade)
    c.line(x, H-top-size-2, x+w, H-top-size-2)
    c.linkURL(url, (x, H-top-size-4, x+w, H-top+1), relative=0, thickness=0)
    return w


def footer(page):
    rule(746)
    text(M, 757, "GASDOCKET  /  PRIMUS BUILDER SUBMISSION", 8, "Bold", MUTED)
    text(W-M-33, 757, f"0{page} / 03", 8, "Mono", MUTED)


def page_title(index, kicker, title):
    text(M, 38, f"{index:02d}    {kicker}", 9, "Bold", VIOLET)
    text(M, 58, title, 32, "Bold", INK)


# Cover
box(0, 0, W, 329, NAVY)
text(M, 43, "PRIMUS BUILDER  /  ERC-4337 INFRASTRUCTURE", 9, "Bold", HexColor("#C7B6FF"))
image(ROOT / "public" / "brand" / "icon-192.png", 465, 47, 96, 96)
text(M, 82, "GasDocket", 58, "Bold", white)
text(M, 169, "Close the books.", 25, "Bold", white)
text(M, 204, "Keep the records private.", 25, "Bold", HexColor("#C7ADFF"))
paragraph(M, 254, "Confidential gas sponsorship reconciliation for wallet platforms and billing teams.", 390, 13, 18, HexColor("#DDDEF1"))
link(M, 303, "Launch production workspace", SITE, 10, HexColor("#E7DCFF"))
link(M + 204, 303, "Public source repository", REPO, 10, HexColor("#E7DCFF"))

text(M, 353, "A balanced total can hide two errors.", 25, "Bold")
paragraph(M, 391, "Three billing teams reconcile a frozen ERC-4337 receipt set. One operation is missing, one is claimed twice, and both cost the same. The invoice total matches the frozen receipt total even though two accounting entries are wrong.", WIDTH, 11, 15)
col = (WIDTH - 18) / 3
for i, (label, amount, shade) in enumerate([
    ("UNBOOKED GAS", "0.00002 ETH", AMBER),
    ("OVERBOOKED GAS", "0.00002 ETH", VIOLET),
    ("NET DIFFERENCE", "0 ETH", INK),
]):
    x = M + i*(col + 9)
    box(x, 449, col, 66, LIGHT, radius=7)
    text(x+12, 461, label, 8, "Bold", shade)
    text(x+12, 481, amount, 18, "Bold", INK)

image(SHOTS / "desktop.png", M, 530, WIDTH, 188)
box(321, 530, 246, 188, LIGHT, radius=8)
text(337, 545, "AFTER BEACON REVISION 2", 8.5, "Bold", VIOLET)
text(335, 567, "32 / 32", 36, "Bold", INK)
text(338, 614, "receipts matched", 14, "Bold", INK)
paragraph(338, 646, "One corrected report replaces its prior revision. Both original exceptions clear.", 208, 10.5, 14)
link(338, 690, "Reproduce the result", SITE+"review.html", 9)
text(M, 720, "Production capture · the original synthetic close in the owner workspace", 8.5, "Body", MUTED)
footer(1)
c.showPage()

# Architecture and differentiation
page_title(2, "TECHNICAL DESIGN", "Private inputs, pooled counts")
paragraph(M, 106, "Primus BFV lets an independent evaluator calculate receipt counts while each app’s customer-to-operation mapping stays encrypted. The fixed public manifest gives every contributor the same coefficient order.", WIDTH, 11, 15)
y = 165
for step, heading, description in [
    ("01", "Owner freezes the close", "Create a fresh public key and export it with the public receipt manifest. Keep the secret key in the owner’s browser worker."),
    ("02", "Three contributors encrypt independently", "Encode one billing bit per receipt, zero-pad to 32 coefficients, then send the ciphertext to the evaluator and a revision notice to the owner."),
    ("03", "Independent evaluator adds ciphertexts", "Check scope, key binding, and accepted revisions. Two BFV additions produce a pooled vector. Return only the encrypted result and its revision snapshot."),
    ("04", "Owner reconciles and corrects", "Check the revision snapshot, decrypt counts from zero through three, and calculate original, gross and net amounts in exact wei. A newer report replaces its slot."),
]:
    box(M, y, 35, 26, LIGHT, radius=5)
    text(M+7, y+5, step, 10, "Mono", VIOLET)
    text(M+48, y-1, heading, 14, "Bold")
    paragraph(M+48, y+22, description, WIDTH-48, 10.2, 13)
    y += 67

rule(439)
text(M, 454, "Where the product differs", 17, "Bold")
paragraph(M, 481, "Pimlico reports actual sponsorship costs. Chit privately attributes new sponsorship through its own paymaster settlement. GasDocket starts with existing operation receipts and reconciles independent billing ledgers before posting a close.", WIDTH, 10.5, 14)
link(M, 530, "Pimlico billing model", "https://docs.pimlico.io/guides/pricing", 9)
link(M+145, 530, "Chit implementation", "https://github.com/ajanaku1/chit#what-chit-does", 9)
link(M+282, 530, "Pinned Primus source", f"https://github.com/primus-labs/primus-fhe/tree/{PIN}", 9)

box(M, 555, WIDTH, 154, HexColor("#F5F4FA"), radius=8)
text(M+13, 567, "Trust boundaries", 14, "Bold")
paragraph(M+13, 592, "The prototype uses experimental parameters and synthetic data. Contributors and delivery channels are trusted. Digests and revision checks provide consistency, while contributor truth and remote evaluation correctness remain unproven.", WIDTH-26, 10, 13)
paragraph(M+13, 639, "The owner can open individual ciphertexts it obtains, including through collusion. Pooled counts and successive revisions can leak assignments when combined with other knowledge. Losing the in-memory key means restarting the close.", WIDTH-26, 10, 13)
link(M+13, 686, "Full trust and recovery notes", SITE+"trust.html", 9)
footer(2)
c.showPage()

# Reviewer workflow
page_title(3, "INDEPENDENT REPRODUCTION", "Run the complete close")
paragraph(M, 106, "Start with Run guided close for a quick review. It performs genuine Primus computation in dedicated browser workers. For the separate-browser path, reproduce these file exchanges.", WIDTH, 11, 15)
y = 158
for number, content in [
    ("1", "Create an encrypted close in Close Studio and export its public setup. Keep the owner tab open."),
    ("2", "Open Atlas, Beacon and Current in separate browsers. Import the setup, load the example assignments, and encrypt revision 1. Send the encrypted reports to the evaluator and notices to the owner."),
    ("3", "In a separate evaluator browser, import the same setup and the three reports. Aggregate ciphertext. Import its result into the owner tab. Check the omission, duplicate, and zero net difference."),
    ("4", "Load Beacon’s example correction and send revision 2. Re-aggregate. The owner should see all 32 receipts match. Export the minimized summary from Close history."),
]:
    text(M, y, number + ".", 11, "Bold", VIOLET)
    y = paragraph(M+22, y, content, WIDTH-22, 10.4, 14) + 10

image(SHOTS / "contributor.png", M, 334, 256, 157)
image(SHOTS / "evaluator.png", M+268, 334, 256, 157)
text(M, 493, "Contributor: encrypt and export", 9, "Bold")
text(M+268, 493, "Evaluator: aggregate ciphertext", 9, "Bold")

box(M, 520, WIDTH, 139, LIGHT, radius=8)
text(M+14, 531, "Evidence shipped with the release", 15, "Bold")
paragraph(M+14, 559, "Offline gate: two fresh-key runs, 192 verified receipt counts, 34 rejection checks. Unit tests cover every supported count at all 32 positions. Production tests cover guided and five-browser workflows at desktop and mobile widths, stale revisions, minimized exports and reduced motion.", WIDTH-28, 10.5, 14)
link(M+14, 632, "Production audit", REPO+"/blob/main/docs/production-audit.json", 9)
link(M+159, 632, "Offline gate records", REPO+"/tree/main/checkpoint/feasibility", 9)
link(M+314, 632, "Reviewer guide", SITE+"review.html", 9)

text(M, 681, "Submission scope", 11, "Bold")
paragraph(M, 702, "Static browser application with no live blockchain verification or financial settlement. The reviewer fixtures use a synthetic receipt manifest and synthetic contributor assignments.", WIDTH, 9.5, 13)
footer(3)
c.showPage()
c.save()
print(OUT)
