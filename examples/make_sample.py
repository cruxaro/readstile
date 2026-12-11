from pathlib import Path
from reportlab.pdfgen import canvas

output = Path(__file__).with_name("pier-watch.pdf")
c = canvas.Canvas(str(output), pagesize=(595, 842), invariant=1)
c.setTitle("Pier Watch Field Notes")

def paragraph(x, y, lines, size=11, spacing=16):
    c.setFont("Helvetica", size)
    c.setFillColorRGB(.13, .19, .24)
    for line in lines:
        c.drawString(x, y, line)
        y -= spacing

c.setFillColorRGB(.10, .18, .24)
c.rect(0, 707, 595, 135, fill=True, stroke=False)
c.setFillColorRGB(.94, .97, .98)
c.setFont("Helvetica-Bold", 32)
c.drawString(44, 765, "Pier Watch")
c.setFont("Helvetica", 12)
c.drawString(45, 736, "Field notes for a winter shoreline survey")

paragraph(45, 658, ["Arrival observations", "The north steps were clear by sunrise.", "Record the tide line before checking", "the painted marker at the rail."])
paragraph(322, 658, ["Late shift handoff", "The second team measured wind", "direction at the outer piling.", "Keep that entry with the shift log."])
paragraph(45, 533, ["Survey route", "Start at the public gate and follow", "the lower path toward the boathouse.", "Pause at the first shelter."])
c.setFillColorRGB(.88, .94, .94)
c.roundRect(313, 457, 232, 108, 7, fill=True, stroke=False)
paragraph(328, 540, ["Sidebar: tide card", "Keep the last reading visible.", "Times on the printed card are local."], spacing=15)
c.setFillColorRGB(.28, .47, .53)
for i, width in enumerate([125, 209, 156]):
    c.rect(46, 380 - 19*i, width, 10, fill=True, stroke=False)
paragraph(46, 303, ["Figure 1. Relative shelter distances recorded on foot."], 10)
c.setStrokeColorRGB(.60, .69, .72)
c.line(45, 124, 545, 124)
paragraph(45, 106, ["Footnote: survey notes use the local station clock."], 9)
c.showPage()
paragraph(45, 753, ["Pier Watch: second shift"], 20)
paragraph(45, 710, ["Inventory the marker cards before leaving the shelter.",
                    "Write down any replacement card number in the shared notebook."])
paragraph(45, 640, ["Keep the route log for the next volunteer shift."])
c.showPage()
c.save()
