"""The look of the posting plan's PDF: the software's own default colours and fonts."""

CSS = """
@page { size: A4; margin: 14mm 13mm 16mm; }
* { box-sizing: border-box; }
body { font-family: 'Inter', 'Segoe UI', system-ui, sans-serif; color: #1B1F24; font-size: 10.2pt; line-height: 1.5; margin: 0; background: #fff; }
h1, h2, h3, h4, .ctitle, .brand { font-family: 'Manrope', 'Inter', 'Segoe UI', sans-serif; }
.cover { background: #14482F; color: #fff; border-radius: 18px; padding: 34px 32px 26px; margin-bottom: 18px; }
.cover .brand { color: #C8A14F; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; font-size: 10pt; }
.cover h1 { font-size: 30pt; line-height: 1.12; margin: 10px 0 12px; text-wrap: balance; }
.cover .lead { font-size: 12pt; max-width: 60ch; color: #DDEFE3; margin: 0 0 14px; }
.cover .small { color: #b9d6c4; margin: 14px 0 0; }
.pills span { display: inline-block; border: 1px solid rgba(255,255,255,.35); border-radius: 999px; padding: 3px 11px; margin: 0 6px 6px 0; font-size: 9pt; font-weight: 600; }
h2 { font-size: 15pt; color: #14482F; border-bottom: 2px solid #DDEFE3; padding-bottom: 5px; margin: 24px 0 10px; break-after: avoid; }
h3 { font-size: 11.5pt; margin: 16px 0 6px; break-after: avoid; }
h4 { font-size: 10.5pt; margin: 0 0 4px; color: #14482F; }
h5 { font-size: 8pt; text-transform: uppercase; letter-spacing: .08em; color: #5E646B; margin: 0 0 2px; }
p { margin: 0 0 8px; } ol { margin: 0; padding-left: 17px; } li { margin-bottom: 3px; }
.small { font-size: 8.6pt; color: #5E646B; }
.note { background: #FBF6E9; border-left: 4px solid #C8A14F; border-radius: 0 10px 10px 0; padding: 8px 12px; }
.cols3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 10px; }
.cols2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-bottom: 10px; }
.box { background: #F6F4EF; border: 1px solid #E6E2DA; border-radius: 12px; padding: 11px 12px; break-inside: avoid; }
.box.rec { background: #DDEFE3; border-color: #1E6B45; }
.box p { margin: 0; }
table { width: 100%; border-collapse: collapse; margin: 6px 0 12px; font-size: 9.2pt; }
th { text-align: left; background: #14482F; color: #fff; padding: 6px 8px; font-weight: 600; }
td { padding: 6px 8px; border-bottom: 1px solid #E6E2DA; vertical-align: top; }
tr { break-inside: avoid; }
tbody tr:nth-child(even) td { background: #FAF9F6; }
.cal td:first-child { width: 34px; color: #1E6B45; } .cal .sub { color: #5E646B; font-size: 8.6pt; }
.tags td:last-child { font-size: 8.6pt; color: #14482F; }
.swatches { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin: 8px 0 10px; }
.swatches div { font-size: 8.4pt; display: flex; flex-direction: column; }
.swatches i { height: 38px; border-radius: 9px; margin-bottom: 4px; }
.swatches span { color: #5E646B; }
.card { border: 1px solid #E6E2DA; border-radius: 14px; padding: 12px 14px; margin: 0 0 10px; break-inside: avoid; background: #fff; }
.chead { display: flex; gap: 10px; align-items: center; margin-bottom: 7px; }
.num { background: #1E6B45; color: #fff; font-weight: 800; border-radius: 10px; min-width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; font-size: 12pt; font-variant-numeric: tabular-nums; }
.ctitle { font-weight: 800; font-size: 11.5pt; } .cmeta { font-size: 8.6pt; color: #5E646B; }
.hook { background: #14482F; color: #fff; border-radius: 9px; padding: 7px 11px; font-weight: 700; font-size: 11pt; }
.urdu { font-family: 'Noto Nastaliq Urdu', 'Jameel Noori Nastaleeq', 'Segoe UI', serif; font-size: 11pt; line-height: 2.1; color: #14482F; padding: 2px 4px 0; }
.grid2 { display: grid; grid-template-columns: 1.15fr 1fr; gap: 14px; margin-top: 4px; }
.grid2 p { font-size: 9.2pt; margin-bottom: 6px; } .cap { background: #F6F4EF; border-radius: 9px; padding: 7px 10px; }
.foot { display: flex; justify-content: space-between; font-size: 8.2pt; color: #5E646B; border-top: 1px dashed #E6E2DA; padding-top: 5px; margin-top: 2px; }
.flow { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; margin: 8px 0 12px; }
.flow div { background: #DDEFE3; border-radius: 10px; padding: 8px; font-size: 8.4pt; display: flex; flex-direction: column; gap: 2px; }
.flow b { color: #14482F; font-size: 9pt; }
pre { background: #1B1F24; color: #F6F4EF; border-radius: 10px; padding: 10px 12px; font-size: 8pt; line-height: 1.45; white-space: pre-wrap; break-inside: avoid; font-family: Consolas, 'Courier New', monospace; }
"""
