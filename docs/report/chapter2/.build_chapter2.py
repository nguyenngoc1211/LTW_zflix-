from pathlib import Path
import re
from PIL import Image, ImageDraw, ImageFont
from docx import Document
from docx.shared import Cm, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.style import WD_STYLE_TYPE
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / 'CHUONG_2_ZFLIX_HOAN_CHINH.md'
OUTPUT = ROOT / 'CHUONG_2_ZFLIX_HOAN_CHINH.docx'
FIG = ROOT / 'figures'
FIG.mkdir(exist_ok=True)

diagrams = {
    'use-case': ('TÁC NHÂN', ['Khách', 'Người dùng', 'Moderator', 'Admin'], 'NHÓM TÁC VỤ', ['Khám phá phim và bài công khai', 'Bình luận · VIP · Cộng đồng · nhiệm vụ', 'Duyệt nội dung và đơn VIP', 'Quản lý người dùng · cấu hình · thưởng']),
    'data-model': ('TÀI KHOẢN', ['users'], 'NHÓM DỮ LIỆU LIÊN KẾT', ['auth_sessions · security_events', 'comments · movie_comment_votes', 'notifications · transactions · user_subscriptions', 'community_posts · comments · votes · follows', 'point_transactions · quest_claims · leaderboards']),
    'auth-flow': ('YÊU CẦU', ['Thông tin đăng nhập'], 'XÁC THỰC', ['Kiểm tra user · bcrypt', 'MFA nếu đã bật'], 'KẾT QUẢ', ['auth_sessions · JWT · refresh cookie']),
    'comment-flow': ('GỬI', ['Nội dung · ảnh · parent_id'], 'XỬ LÝ', ['Xác thực · quyền · idempotency', 'Ghi comments · cập nhật bộ đếm'], 'LIÊN KẾT', ['Thông báo · điểm hợp lệ']),
    'notification-flow': ('SỰ KIỆN', ['Trả lời · VIP · bảo mật · tập mới'], 'LƯU', ['Chọn người nhận · chống trùng', 'notifications trong MongoDB'], 'PHÁT', ['Socket.IO room user:id', 'REST khi người dùng mở lại']),
    'vip-flow': ('NGƯỜI DÙNG', ['Chọn gói · tạo đơn PENDING', 'Gửi xác nhận WAITING_REVIEW'], 'NHÂN VIÊN', ['Duyệt hoặc từ chối'], 'KẾT QUẢ', ['PAID: gia hạn VIP', 'REJECTED: lưu lý do · thông báo']),
    'points-flow': ('HÀNH ĐỘNG', ['Bài · bình luận · review · vote'], 'KIỂM TRA', ['Điều kiện · trùng · hạn mức ngày', 'Cờ bất thường nếu cần'], 'SỔ ĐIỂM', ['Giao dịch cộng hoặc hoàn']),
    'quest-flow': ('TIẾN ĐỘ', ['Đọc giao dịch điểm hợp lệ'], 'NHẬN THƯỞNG', ['Kiểm tra kỳ · evidence', 'quest_claims duy nhất'], 'KẾT QUẢ', ['Điểm thưởng · thông báo']),
    'ranking-flow': ('THÁNG', ['Tổng điểm · Top 100 · chốt'], 'XÉT DUYỆT', ['pending_review', 'Admin duyệt hoặc loại'], 'THƯỞNG', ['VIP có thời hạn / huy hiệu', 'Lưu nguồn và thông báo']),
}

def diagram(name, spec):
    blocks = [(spec[i], spec[i+1]) for i in range(0, len(spec), 2)]
    w, h = 2400, 600 if max(len(b[1]) for b in blocks) >= 5 else 490
    im = Image.new('RGB', (w, h), 'white')
    d = ImageDraw.Draw(im)
    font = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 41)
    bold = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 43)
    if name == 'use-case':
        title_font=ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf',38)
        d.text((330,35),'Tác nhân',font=title_font,fill='#213f58',anchor='mt')
        d.text((1600,35),'Ca sử dụng chính',font=title_font,fill='#213f58',anchor='mt')
        for i,(actor,case) in enumerate(zip(spec[1],spec[3])):
            yy=115+i*85
            d.rounded_rectangle((90,yy,570,yy+62),radius=14,fill='#d9e8f2',outline='#678aa4',width=4)
            d.text((330,yy+31),actor,font=font,fill='#20313d',anchor='mm')
            d.line((580,yy+31,780,yy+31),fill='#476d88',width=5)
            d.ellipse((790,yy-12,2320,yy+75),fill='#eef4f8',outline='#678aa4',width=4)
            d.text((1555,yy+31),case,font=font,fill='#20313d',anchor='mm')
        im.save(FIG/(name+'.png'),dpi=(300,300))
        return
    gap = 105
    bw = (w - 160 - gap*(len(blocks)-1)) // len(blocks)
    top, bottom = 55, h-55
    for i,(title,lines) in enumerate(blocks):
        x = 80+i*(bw+gap)
        d.rounded_rectangle((x,top,x+bw,bottom), radius=21, fill='#eef4f8', outline='#678aa4', width=5)
        d.rounded_rectangle((x,top,x+bw,top+78), radius=21, fill='#d7e6f0')
        d.text((x+bw/2,top+38),title,font=bold,fill='#213f58',anchor='mm')
        line_h = (bottom-top-95) / max(1,len(lines))
        for j,line in enumerate(lines):
            # Wrap within the block without shrinking the type excessively.
            words=line.split(' '); rows=[]; row=''
            for word in words:
                candidate=(row+' '+word).strip()
                if d.textbbox((0,0),candidate,font=font)[2] > bw-44 and row:
                    rows.append(row); row=word
                else: row=candidate
            if row: rows.append(row)
            yy=top+102+j*line_h
            for k,part in enumerate(rows):
                d.text((x+bw/2,yy+k*48),part,font=font,fill='#20313d',anchor='mt')
        if i<len(blocks)-1:
            ax=x+bw+15; ay=h/2
            d.line((ax,ay,ax+65,ay),fill='#476d88',width=7)
            d.polygon([(ax+65,ay),(ax+45,ay-15),(ax+45,ay+15)],fill='#476d88')
    im.save(FIG/(name+'.png'),dpi=(300,300))

for name,spec in diagrams.items(): diagram(name,spec)

doc=Document()
sec=doc.sections[0]
sec.page_width=Cm(21); sec.page_height=Cm(29.7)
sec.left_margin=Cm(3); sec.right_margin=Cm(2)
sec.top_margin=Cm(2.5); sec.bottom_margin=Cm(2.5)
sec.header_distance=Cm(1.25); sec.footer_distance=Cm(1.25)

normal=doc.styles['Normal']
normal.font.name='Times New Roman'; normal.font.size=Pt(13)
normal.font.color.rgb=RGBColor(0,0,0)
normal.paragraph_format.line_spacing=1.5
normal.paragraph_format.first_line_indent=Cm(1)
normal.paragraph_format.space_after=Pt(3)
normal.paragraph_format.alignment=WD_ALIGN_PARAGRAPH.JUSTIFY
for style_name,size,before,after in [('Title',16,0,12),('Heading 1',15,14,8),('Heading 2',14,12,6),('Heading 3',13,10,5)]:
    st=doc.styles[style_name]
    st.font.name='Times New Roman'; st.font.size=Pt(size); st.font.bold=True; st.font.color.rgb=RGBColor(0,0,0)
    st.paragraph_format.space_before=Pt(before); st.paragraph_format.space_after=Pt(after)
    st.paragraph_format.keep_with_next=True
    st.paragraph_format.first_line_indent=Cm(0)
    st.paragraph_format.alignment=WD_ALIGN_PARAGRAPH.LEFT
caption=doc.styles.add_style('ZFLIX Caption', WD_STYLE_TYPE.PARAGRAPH)
caption.font.name='Times New Roman'; caption.font.size=Pt(11); caption.font.italic=True
caption.paragraph_format.alignment=WD_ALIGN_PARAGRAPH.CENTER
caption.paragraph_format.space_before=Pt(4); caption.paragraph_format.space_after=Pt(8)
caption.paragraph_format.keep_with_next=False
placeholder=doc.styles.add_style('ZFLIX Placeholder', WD_STYLE_TYPE.PARAGRAPH)
placeholder.font.name='Times New Roman'; placeholder.font.size=Pt(11); placeholder.font.italic=True
placeholder.paragraph_format.alignment=WD_ALIGN_PARAGRAPH.CENTER
placeholder.paragraph_format.space_before=Pt(8); placeholder.paragraph_format.space_after=Pt(8)

def cell_shading(cell, fill):
    tcPr=cell._tc.get_or_add_tcPr(); shd=OxmlElement('w:shd'); shd.set(qn('w:fill'),fill); tcPr.append(shd)
def cell_border(cell):
    tcPr=cell._tc.get_or_add_tcPr(); borders=OxmlElement('w:tcBorders')
    for edge in ('top','left','bottom','right'):
        e=OxmlElement('w:'+edge); e.set(qn('w:val'),'single'); e.set(qn('w:sz'),'4'); e.set(qn('w:color'),'D9D9D9'); borders.append(e)
    tcPr.append(borders)
def cell_margin(cell):
    tc=cell._tc; tcPr=tc.get_or_add_tcPr(); mar=OxmlElement('w:tcMar')
    for side in ('top','start','bottom','end'):
        e=OxmlElement('w:'+side); e.set(qn('w:w'),'95'); e.set(qn('w:type'),'dxa'); mar.append(e)
    tcPr.append(mar)
def add_table(lines):
    rows=[[x.strip() for x in line.strip().strip('|').split('|')] for line in lines]
    if len(rows)>1 and all(re.fullmatch(r':?-{3,}:?',x) for x in rows[1]): rows.pop(1)
    n=max(len(r) for r in rows)
    t=doc.add_table(rows=len(rows),cols=n)
    t.alignment=WD_TABLE_ALIGNMENT.CENTER; t.autofit=False
    total=16.0
    widths=[2.4,4.5,total-6.9] if n==3 else ([2.3,4.0,4.0,5.7] if n==4 else [total/n]*n)
    if n==2: widths=[5.2,10.8]
    for i,row in enumerate(rows):
        for j in range(n):
            c=t.cell(i,j); c.width=Cm(widths[j]); c.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER
            c.text=plain(row[j]) if j<len(row) else ''
            cell_border(c); cell_margin(c)
            if i==0: cell_shading(c,'D9E8F2')
            elif i%2==0: cell_shading(c,'F7FAFC')
            for p in c.paragraphs:
                p.paragraph_format.first_line_indent=Cm(0); p.paragraph_format.line_spacing=1.12
                p.paragraph_format.space_after=Pt(0); p.alignment=WD_ALIGN_PARAGRAPH.LEFT
                for run in p.runs:
                    run.font.name='Times New Roman'; run.font.size=Pt(10.5)
                    if i==0: run.font.bold=True
    for row in t.rows:
        trPr=row._tr.get_or_add_trPr(); cant=OxmlElement('w:cantSplit'); trPr.append(cant)
    t.rows[0]._tr.get_or_add_trPr().append(OxmlElement('w:tblHeader'))
    doc.add_paragraph().paragraph_format.space_after=Pt(0)

def plain(s):
    return re.sub(r'`([^`]+)`',r'\1',s).replace('**','')

lines=SOURCE.read_text(encoding='utf-8').splitlines()
i=0
while i<len(lines):
    line=lines[i].strip()
    if not line: i+=1; continue
    if line.startswith('|'):
        table=[]
        while i<len(lines) and lines[i].strip().startswith('|'):
            table.append(lines[i]);i+=1
        add_table(table);continue
    if line.startswith('# '): doc.add_paragraph(plain(line[2:]),style='Title')
    elif line.startswith('## '): doc.add_paragraph(plain(line[3:]),style='Heading 1')
    elif line.startswith('### '): doc.add_paragraph(plain(line[4:]),style='Heading 2')
    elif line.startswith('!['):
        m=re.match(r'!\[.*?\]\((.*?)\)',line)
        if m:
            p=doc.add_paragraph();p.alignment=WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.keep_with_next=True
            p.paragraph_format.space_after=Pt(0)
            p.add_run().add_picture(str(ROOT/m.group(1)),width=Cm(15.4))
    elif line.startswith('**Bảng 2.'):
        p=doc.add_paragraph(style='ZFLIX Caption');p.paragraph_format.keep_with_next=True
        p.alignment=WD_ALIGN_PARAGRAPH.LEFT;p.add_run(plain(line)).bold=True
    elif line.startswith('**Hình 2.'):
        doc.add_paragraph(plain(line),style='ZFLIX Caption')
    elif line.startswith('**[CHÈN HÌNH'):
        doc.add_paragraph(plain(line),style='ZFLIX Placeholder')
    elif line.startswith('**') and line.endswith('**'):
        p=doc.add_paragraph(style='Normal');p.add_run(plain(line)).bold=True
    else: doc.add_paragraph(plain(line),style='Normal')
    i+=1

footer=sec.footer.paragraphs[0]
footer.alignment=WD_ALIGN_PARAGRAPH.CENTER
footer.paragraph_format.first_line_indent=Cm(0)
run=footer.add_run('Trang ')
run.font.name='Times New Roman';run.font.size=Pt(11)
fld=OxmlElement('w:fldSimple');fld.set(qn('w:instr'),'PAGE');footer._p.append(fld)
doc.core_properties.title='Chương 2 Phân tích thiết kế và xây dựng các chức năng chính ZFLIX'
doc.core_properties.author='Đỗ Công Dư'
doc.save(OUTPUT)
print(OUTPUT)
