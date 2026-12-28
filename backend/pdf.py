"""Printable visit summaries. Only approved fields belong in the patient copy."""

from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib.colors import HexColor, white
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate, CondPageBreak, Flowable, Frame, KeepTogether, PageTemplate, Paragraph,
    Table, TopPadder,
)

# Bitstream Vera ships with ReportLab. Embed subsets for consistent printing.
for weight, filename in (("Regular", "Vera.ttf"), ("Bold", "VeraBd.ttf")):
    pdfmetrics.registerFont(TTFont(weight, filename))

PAGE_W, PAGE_H = A4
MARGIN = 42
WIDTH = PAGE_W - 2 * MARGIN
INK = HexColor("#132F40")
TEAL = HexColor("#00796F")
MUTED = HexColor("#506579")
RULE = HexColor("#D9E3E7")
MINT = HexColor("#EAF6F3")
MISSING = "Not mentioned"


def text(value):
    if isinstance(value, list):
        return "\n".join(filter(None, map(text, value)))
    return "" if value is None else str(value).strip().replace("₹", "Rs ")


def paragraph(value, size=11, color=INK, bold=False, **options):
    content = text(value) or MISSING
    if content.casefold() == MISSING.casefold() and color != white:
        color, bold = MUTED, False
    style = ParagraphStyle("visit", fontName="Bold" if bold else "Regular",
                           fontSize=size, leading=size * 1.42, textColor=color, **options)
    # User-entered values, including '<' in measurements, are always plain text.
    return Paragraph(escape(content).replace("\n", "<br/>"), style)


class ClinicMark(Flowable):
    """Vector version of the app's pulse mark."""

    def __init__(self):
        super().__init__()
        self.width = self.height = 34

    def draw(self):
        c = self.canv
        c.setFillColor(TEAL)
        c.roundRect(0, 0, 34, 34, 9, stroke=0, fill=1)
        c.setFillColor(white)
        for rect in [(13, 5, 8, 24), (5, 13, 24, 8)]:
            c.roundRect(*rect, 2, stroke=0, fill=1)
        c.setStrokeColor(TEAL)
        c.setLineWidth(1.6)
        c.setLineCap(1)
        c.setLineJoin(1)
        path = c.beginPath()
        path.moveTo(8, 16)
        for point in [(12, 16), (14, 19), (16, 13), (19, 22), (21, 16), (26, 16)]:
            path.lineTo(*point)
        c.drawPath(path)


def letterhead(doctor, date):
    name = text(doctor.get("clinic")) or "Clinic Scribe"
    identity = ", ".join(filter(None, (text(doctor.get("name")), text(doctor.get("qualification")))))
    registration = text(doctor.get("registration"))
    hours = text(doctor.get("timings"))
    lines = [
        "   |   ".join(filter(None, [identity, "Reg. No. " + registration if registration else ""])),
        "   |   ".join(filter(None, [text(doctor.get("address")), text(doctor.get("phone")),
                                    "OPD " + hours if hours else ""])),
    ]
    dated = [paragraph("VISIT DATE", 8, TEAL, True, alignment=TA_RIGHT),
             paragraph(date, 10, alignment=TA_RIGHT, spaceBefore=2)]
    rows = [[ClinicMark(), paragraph(name, 17, INK, True), dated]]
    rows += [["", paragraph(line, 9.5, MUTED), ""] for line in lines if line]
    style = [
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 0),
        ("BOTTOMPADDING", (0, 0), (-1, 0), 6),
        ("BOTTOMPADDING", (0, -1), (-1, -1), 14),
        ("LINEBELOW", (0, -1), (-1, -1), 1, RULE),
    ]
    for i in range(1, len(rows)):
        style.append(("SPAN", (1, i), (2, i)))
    return Table(rows, colWidths=[45, WIDTH - 224, 179], style=style, splitInRow=1)


def patient_details(patient):
    def field(label, key):
        return [paragraph(label, 8.3, TEAL, True),
                paragraph(patient.get(key), 12, INK, True, spaceBefore=3)]

    rows = [[field("PATIENT NAME", "name"), "", field("AGE", "age"), field("SEX", "sex")],
            [paragraph("Allergies", 10, TEAL, True), paragraph(patient.get("allergies"), 10.5), "", ""]]
    return Table(rows, colWidths=[80, WIDTH * .54 - 80, WIDTH * .20, WIDTH * .26], splitInRow=1, style=[
        ("SPAN", (0, 0), (1, 0)),
        ("BACKGROUND", (0, 0), (-1, -1), MINT),
        ("LINEBEFORE", (0, 0), (0, -1), 3, TEAL),
        ("LINEABOVE", (0, 1), (-1, 1), .6, HexColor("#C8E3DD")),
        ("SPAN", (1, 1), (3, 1)),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 14),
        ("TOPPADDING", (0, 0), (-1, 0), 11),
        ("BOTTOMPADDING", (0, 0), (-1, 0), 11),
        ("TOPPADDING", (0, 1), (-1, 1), 8),
        ("BOTTOMPADDING", (0, 1), (-1, 1), 8),
    ])


def heading(title, compact):
    return paragraph(title, 13, TEAL, True, spaceBefore=14 if compact else 21, spaceAfter=5)


def detail(label, value, compact):
    padding = 6 if compact else 9
    return Table([[paragraph(label, 10, MUTED, True), paragraph(value)]],
                 colWidths=[144, WIDTH - 144], splitInRow=1, style=[
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), padding),
        ("BOTTOMPADDING", (0, 0), (-1, -1), padding),
        ("LINEBELOW", (0, 0), (-1, -1), .55, RULE),
    ])


def medicine_table(medicines, compact):
    if not medicines:
        return paragraph(MISSING, spaceBefore=3)
    padding = 5 if compact else 7
    columns = [("Medicine", "name"), ("Dose", "dose"), ("Frequency", "frequency"),
               ("Food", "food"), ("Duration", "duration")]
    rows = [[paragraph(label, 9, white, True) for label, _ in columns]]
    for item in medicines:
        if not isinstance(item, dict):
            item = {"name": item}
        rows.append([paragraph(item.get(key), 9.5, INK, key == "name") for _, key in columns])
    return Table(rows, colWidths=[WIDTH * w for w in (.25, .17, .22, .19, .17)],
                 repeatRows=1, splitInRow=1, spaceBefore=9, style=[
        ("BACKGROUND", (0, 0), (-1, 0), HexColor("#115452")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [HexColor("#F1F7F7"), white]),
        ("LINEBELOW", (0, 1), (-1, -1), .5, RULE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), padding),
        ("BOTTOMPADDING", (0, 0), (-1, -1), padding),
    ])


def stationery(canvas, doc, date):
    canvas.setFillColor(TEAL)
    canvas.rect(0, PAGE_H - 5, PAGE_W, 5, fill=1, stroke=0)
    canvas.setStrokeColor(RULE)
    canvas.setLineWidth(.7)
    canvas.line(MARGIN, 48, PAGE_W - MARGIN, 48)
    canvas.setFont("Bold", 8.5)
    canvas.setFillColor(TEAL)
    canvas.drawString(MARGIN, 29, "Clinic Scribe")
    canvas.setFillColor(MUTED)
    canvas.setFont("Regular", 8.5)
    canvas.drawRightString(PAGE_W - MARGIN, 29, f"Page {doc.page}")
    if doc.page > 1:
        canvas.setFillColor(INK)
        canvas.setFont("Bold", 11)
        canvas.drawString(MARGIN, PAGE_H - 39, "Consultation summary")
        canvas.setFillColor(MUTED)
        canvas.setFont("Regular", 9.5)
        canvas.drawRightString(PAGE_W - MARGIN, PAGE_H - 39, text(date))
        canvas.line(MARGIN, PAGE_H - 52, PAGE_W - MARGIN, PAGE_H - 52)


def build_pdf(record):
    output = BytesIO()
    date = record.get("datetime")
    medicines = record.get("medicines") or []
    compact = len(medicines) >= 3

    doc = BaseDocTemplate(output, pagesize=A4, title="Consultation summary", author="Clinic Scribe")
    for key, top in (("first", 34), ("continuation", 65)):
        frame = Frame(MARGIN, 61, WIDTH, PAGE_H - top - 61, leftPadding=0, rightPadding=0,
                      topPadding=0, bottomPadding=0)
        doc.addPageTemplates(PageTemplate(key, [frame], autoNextPageTemplate="continuation",
                                          onPage=lambda c, d: stationery(c, d, date)))

    signature = Table([[paragraph("Doctor's signature", 9, MUTED, alignment=TA_RIGHT)]],
                      colWidths=[152], hAlign="RIGHT", spaceBefore=44, style=[
        ("LINEABOVE", (0, 0), (-1, 0), .7, MUTED),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
    ])
    # Allow long lists to start on this page and carry the column labels forward.
    # Keep a short care plan on one page together with the signature.
    care = [
        heading("Care plan", compact),
        detail("Tests", record.get("tests"), compact),
        detail("Advice", record.get("advice"), compact),
        detail("Follow-up", record.get("follow_up"), compact),
        TopPadder(signature),
    ]
    story = [
        letterhead(record.get("doctor") or {}, date),
        paragraph("Consultation summary", 22, INK, True, spaceBefore=17, spaceAfter=14),
        patient_details(record.get("patient") or {}),
        CondPageBreak(98),
        heading("Clinical assessment", compact),
        detail("Presenting concerns", record.get("complaints"), compact),
        detail("Clinical findings", record.get("findings"), compact),
        detail("Diagnosis", record.get("diagnosis"), compact),
        CondPageBreak(132 if medicines else 68),
        heading("Medicines", compact),
        medicine_table(medicines, compact),
        KeepTogether(care),
    ]
    doc.build(story)
    return output.getvalue()
