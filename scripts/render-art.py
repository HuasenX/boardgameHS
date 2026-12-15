"""Render the photograph windows of the supplied print sheets without the obsolete rules."""
import sys, subprocess
from pathlib import Path
import fitz
doc=fitz.open(sys.argv[1])
assert len(doc)==12
output=Path('art/ts')
output.mkdir(exist_ok=True)
for n in range(1,104):
    page=doc[(n-1)//9]
    # In the earlier print sheets 35, 81 and 101 used different numbers.
    card={35:81,81:101,101:35}.get(n,n)
    x=(n-1)%3*177.0+88
    y=((n-1)%9//3)*243.5+75
    photo=page.get_pixmap(matrix=fitz.Matrix(1.8,1.8),clip=fitz.Rect(x,y,x+114,y+87))
    subprocess.run(['convert','png:-','-quality','73',str(output/f'{card}.webp')],input=photo.tobytes('png'),check=True)
