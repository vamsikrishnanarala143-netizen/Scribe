from fpdf import FPDF

def clean(v):
    # Built-in PDF fonts are Latin-1 only
    return str(v or "Not mentioned").replace("₹", "Rs ").encode("latin-1", "replace").decode("latin-1")

def build_pdf(r):
    d, p = r.get("doctor", {}), r.get("patient", {})
    pdf = FPDF()
    pdf.add_page()
    def line(text, size=11, style="", gap=6):
        pdf.set_font("Helvetica", style, size)
        pdf.multi_cell(0, gap, clean(text), new_x="LMARGIN", new_y="NEXT")
    line(d.get("clinic") or "Clinic", 16, "B", 8)
    line(f"{d.get('name','')}, {d.get('qualification','')}  |  Reg. No. {d.get('registration','')}")
    line(f"{d.get('address','')}  |  {d.get('phone','')}  |  OPD: {d.get('timings','')}", 9)
    pdf.line(10, pdf.get_y() + 1, 200, pdf.get_y() + 1)
    pdf.ln(4)
    line(f"Patient: {p.get('name')}   Age: {p.get('age')}   Sex: {p.get('sex')}")
    line(f"Date: {r.get('datetime')}")
    line(f"Allergies: {p.get('allergies')}", style="B")
    for key in ("complaints", "findings", "diagnosis", "medicines", "tests", "advice", "follow_up"):
        pdf.ln(3)
        line(key.replace("_", "-").capitalize(), 12, "B")
        if key != "medicines":
            line(r.get(key))
            continue
        for i, m in enumerate(r.get(key) or [], 1):
            line(f"{i}. " + " | ".join(clean(m.get(k)) for k in ("name", "dose", "frequency", "food", "duration")))
        if not r.get(key):
            line("Not mentioned")
    pdf.ln(18)
    line("Doctor's signature: ______________________")
    return bytes(pdf.output())
