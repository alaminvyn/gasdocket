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
    ("GROSS OMISSIONS", "0.00002 ETH", AMBER),
    ("GROSS OVERBOOKINGS", "0.00002 ETH", VIOLET),
    ("NET DIFFERENCE", "0 ETH", INK),
]):
    x = M + i*(col + 9)
    box(x, 449, col, 66, LIGHT, radius=7)
    text(x+12, 461, label, 8, "Bold", shade)
    text(x+12, 481, amount, 18, "Bold", INK)

image(SHOTS / "desktop.png", M, 530, 270, 188)
box(321, 530, 246, 188, LIGHT, radius=8)
text(337, 545, "AFTER BEACON REVISION 2", 8.5, "Bold", VIOLET)
text(335, 567, "32 / 32", 36, "Bold", INK)
text(338, 614, "receipts matched", 14, "Bold", INK)
paragraph(338, 646, "A replacement report clears both exceptions. The owner reviews the new result and prepares it for human sign-off.", 208, 10.5, 14)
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
    ("04", "Owner opens and reviews the pool", "Check the revision snapshot, decrypt counts from zero through three, and calculate exact wei totals. A replacement requires fresh aggregation, decryption and review."),
]:
    box(M, y, 35, 26, LIGHT, radius=5)
    text(M+7, y+5, step, 10, "Mono", VIOLET)
    text(M+48, y-1, heading, 14, "Bold")
    paragraph(M+48, y+22, description, WIDTH-48, 10.2, 13)
    y += 67

rule(439)
text(M, 454, "Where the product differs", 17, "Bold")
paragraph(M, 481, "Pimlico bills actual sponsorship costs. Chit privately attributes new sponsorship through its own settlement flow. GasDocket starts with existing operation receipts and finds gaps and overlaps between independent ledgers before human sign-off.", WIDTH, 10.5, 14)
link(M, 530, "Pimlico billing model", "https://docs.pimlico.io/guides/pricing", 9)
link(M+145, 530, "Chit implementation", "https://github.com/ajanaku1/chit#what-chit-does", 9)
link(M+282, 530, "Pinned Primus source", f"https://github.com/primus-labs/primus-fhe/tree/{PIN}", 9)

box(M, 555, WIDTH, 154, HexColor("#F5F4FA"), radius=8)
text(M+13, 567, "Trust boundaries", 14, "Bold")
paragraph(M+13, 592, "The prototype uses experimental parameters and synthetic billing assignments. It relies on honest contributors and trusted file delivery. Digests and revisions check consistency. Remote evaluation lacks independent cryptographic certification.", WIDTH-26, 10, 13)
paragraph(M+13, 639, "The owner can open individual ciphertexts it obtains, including through collusion. Pooled counts and successive revisions can leak assignments when combined with other knowledge. Losing the in-memory key means restarting the close.", WIDTH-26, 10, 13)
link(M+13, 686, "Full trust and recovery notes", SITE+"trust.html", 9)
footer(2)
c.showPage()

# Reviewer workflow
page_title(3, "INDEPENDENT REPRODUCTION", "Run the complete close")
paragraph(M, 106, "Run guided close in Close Studio. Filter Missing and Duplicate, review the result, and apply Beacon’s correction. Select Resolved to inspect the changes from 0 to 1 and 2 to 1.", WIDTH, 11, 15)
y = 153
for number, content in [
    ("1", "For separate browsers, create a close session, lock the manifest, and export the public setup. Keep the owner tab open."),
    ("2", "Import setup in Atlas, Beacon, Current and the evaluator. Encrypt the example assignments in each contributor browser. Send reports to the evaluator and notices to the owner."),
    ("3", "Aggregate ciphertext. In the owner tab, import and decrypt the pool. Repeat with Beacon revision 2, review the 32 matches, and select Prepare sign-off to export the minimized report."),
]:
    text(M, y, number + ".", 11, "Bold", VIOLET)
    y = paragraph(M+22, y, content, WIDTH-22, 10.4, 14) + 10

image(SHOTS / "corrected.png", M, 276, 255, 186)
image(SHOTS / "base-receipts.png", M+268, 276, 255, 186)
text(M, 469, "Corrected close and sign-off readiness", 9, "Bold")
text(M+268, 469, "Historical Base receipts", 9, "Bold")

box(M, 492, WIDTH, 101, LIGHT, radius=8)
text(M+14, 503, "Three public Base receipts, checked at collection", 15, "Bold")
paragraph(M+14, 529, "The read-only fixture preserves exact EntryPoint logs totaling 5,631,246,888,776 wei. Synthetic assignments produce [0, 1, 2]. After Beacon’s revision the pooled result is [1, 1, 1].", WIDTH-28, 10.5, 14)
link(M+14, 571, "Base receipt evidence", SITE+"review.html#base-receipts", 9)

text(M, 614, "Verification records", 15, "Bold")
paragraph(M, 638, "The offline gate recorded 192 verified counts and 34 rejection checks. The production audit covers five-browser role separation, stale pools, two viewport sizes, export accuracy, and explicit sign-off readiness. Final accounting sign-off stays with humans.", WIDTH, 10.5, 14)
link(M, 704, "Production audit", REPO+"/blob/main/docs/production-audit.json", 9)
link(M+145, 704, "Offline gate records", REPO+"/tree/main/checkpoint/feasibility", 9)
link(M+300, 704, "Reviewer guide", SITE+"review.html", 9)
footer(3)
c.showPage()
c.save()
print(OUT)
