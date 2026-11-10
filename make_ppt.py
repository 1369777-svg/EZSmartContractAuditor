from pptx import Presentation
from pptx.util import Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN

prs = Presentation()
bg_color = RGBColor(30, 30, 40)
text_color = RGBColor(255, 255, 255)
accent_color = RGBColor(39, 174, 96)

def add_slide(title, content):
    slide = prs.slides.add_slide(prs.slide_layouts[1])
    background = slide.background
    fill = background.fill
    fill.solid()
    fill.fore_color.rgb = bg_color
    
    title_shape = slide.shapes.title
    title_shape.text = title
    title_shape.text_frame.paragraphs[0].font.color.rgb = accent_color
    title_shape.text_frame.paragraphs[0].font.size = Pt(36)
    title_shape.text_frame.paragraphs[0].font.bold = True

    body_shape = slide.shapes.placeholders[1]
    tf = body_shape.text_frame
    tf.text = content
    for paragraph in tf.paragraphs:
        paragraph.font.color.rgb = text_color
        paragraph.font.size = Pt(20)
        paragraph.alignment = PP_ALIGN.LEFT

# Slide 1: Title
slide = prs.slides.add_slide(prs.slide_layouts[0])
background = slide.background
fill = background.fill
fill.solid()
fill.fore_color.rgb = bg_color

title = slide.shapes.title
title.text = "EZ Smart Contract Auditor"
title.text_frame.paragraphs[0].font.color.rgb = accent_color
title.text_frame.paragraphs[0].font.size = Pt(48)
title.text_frame.paragraphs[0].font.bold = True

subtitle = slide.placeholders[1]
subtitle.text = "AI-Powered Web3 Security in One Click"
subtitle.text_frame.paragraphs[0].font.color.rgb = text_color
subtitle.text_frame.paragraphs[0].font.size = Pt(24)

# Slide 2: Problem
add_slide("The Problem", 
"• Smart contract audits cost $5,000+ and take weeks\n"
"• 90% of exploits are caused by simple errors\n"
"• Regular users cannot verify tokens before buying")

# Slide 3: Solution
add_slide("Our Solution", 
"• Telegram bot that finds vulnerabilities in 30 seconds\n"
"• Powered by DeepSeek V3 (state-of-the-art AI)\n"
"• Supports Ethereum, BSC, Polygon, PulseChain\n"
"• Generates a PDF report with a security score")

# Slide 4: How It Works
add_slide("How It Works", 
"1. User sends a contract address to the bot\n"
"2. Bot fetches source code via Etherscan / Blockscout\n"
"3. AI pipeline analyzes the code for risks\n"
"4. User receives a report and a score (0-100)")

# Slide 5: Business Model
add_slide("Business Model", 
"• Pay-as-you-go model (Telegram Stars)\n"
"• Price: 100 Stars (~$2) per audit\n"
"• Cost: $0.005 per AI run\n"
"• Gross margin: > 99%")

# Slide 6: Market
add_slide("Market Opportunity", 
"• Web3 security is a $1.5B market\n"
"• Millions of traders use Telegram daily\n"
"• Our bot is the fastest way to check a contract")

# Slide 7: Roadmap
add_slide("Roadmap", 
"• Q4 2026: MVP Launch (Done!)\n"
"• Q1 2027: Automated token monitoring\n"
"• Q2 2027: Wallet integrations (MetaMask, Trust)")

prs.save('EZ_Auditor_Presentation.pptx')
print("Presentation created: EZ_Auditor_Presentation.pptx")
