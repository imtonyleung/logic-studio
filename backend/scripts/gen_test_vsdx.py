import zipfile
import os

out = os.path.join(os.path.dirname(__file__), '..', '..', 'examples', 'test-flowchart.vsdx')

page = """<?xml version="1.0" encoding="UTF-8"?>
<PageContents xmlns="http://schemas.microsoft.com/office/visio/2012/main">
<Shapes>
<Shape ID="1" Type="Shape" NameU="Process"><Cell N="PinX" V="1.5"/><Cell N="PinY" V="2.5"/><Cell N="Width" V="1.2"/><Cell N="Height" V="0.6"/><Text>开始</Text></Shape>
<Shape ID="2" Type="Shape" NameU="Decision"><Cell N="PinX" V="3.5"/><Cell N="PinY" V="2.5"/><Cell N="Width" V="1"/><Cell N="Height" V="0.8"/><Text>是否通过</Text></Shape>
<Shape ID="3" Type="Shape" NameU="Process"><Cell N="PinX" V="5.5"/><Cell N="PinY" V="2.5"/><Cell N="Width" V="1.2"/><Cell N="Height" V="0.6"/><Text>结束</Text></Shape>
<Shape ID="10" Type="Shape" NameU="Dynamic connector"><Cell N="BeginX" V="2.1"/><Cell N="BeginY" V="2.5"/><Cell N="EndX" V="3"/><Cell N="EndY" V="2.5"/></Shape>
<Shape ID="11" Type="Shape" NameU="Dynamic connector"><Cell N="BeginX" V="4"/><Cell N="BeginY" V="2.5"/><Cell N="EndX" V="4.9"/><Cell N="EndY" V="2.5"/></Shape>
</Shapes>
<Connects>
<Connect FromSheet="10" ToSheet="1" FromCell="BeginX"/>
<Connect FromSheet="10" ToSheet="2" FromCell="EndX"/>
<Connect FromSheet="11" ToSheet="2" FromCell="BeginX"/>
<Connect FromSheet="11" ToSheet="3" FromCell="EndX"/>
</Connects>
</PageContents>"""

pages = """<?xml version="1.0" encoding="UTF-8"?>
<Pages xmlns="http://schemas.microsoft.com/office/visio/2012/main"><Page ID="0" Name="测试流程图"/></Pages>"""

content_types = """<?xml version="1.0"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>"""

with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as f:
    f.writestr('visio/pages/page1.xml', page)
    f.writestr('visio/pages/pages.xml', pages)
    f.writestr('[Content_Types].xml', content_types)

print('Generated:', out, 'size:', os.path.getsize(out))
