# -*- coding: utf-8 -*-
"""Generates Sentrics_PRD_and_Implementation_Plan.pdf  (run: python build_prd_pdf.py)
v1.1 - React Native + Expo, XIAO ESP32S3 + INMP441 mic, BLE, Supabase, Android only."""
import os
import math
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase.pdfmetrics import registerFontFamily
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, Table,
                                TableStyle, PageBreak, CondPageBreak, KeepTogether, Preformatted, NextPageTemplate)
from reportlab.graphics.shapes import Drawing, Rect, String, Line, Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "Sentrics_PRD_and_Implementation_Plan.pdf")
VERSION = "1.2"
DATE = "28 December 2026"

FD = "C:/Windows/Fonts/"
pdfmetrics.registerFont(TTFont("Arial", FD + "arial.ttf"))
pdfmetrics.registerFont(TTFont("Arial-Bold", FD + "arialbd.ttf"))
pdfmetrics.registerFont(TTFont("Arial-Italic", FD + "ariali.ttf"))
pdfmetrics.registerFont(TTFont("Consolas", FD + "consola.ttf"))
registerFontFamily("Arial", normal="Arial", bold="Arial-Bold", italic="Arial-Italic", boldItalic="Arial-Bold")

NAVY = colors.HexColor("#0B1F3A")
BLUE = colors.HexColor("#1E6FD9")
LIGHT = colors.HexColor("#EAF2FC")
RED = colors.HexColor("#D32F2F")
LRED = colors.HexColor("#FDECEC")
GREEN = colors.HexColor("#2E7D32")
LGREEN = colors.HexColor("#E8F5E9")
AMBER = colors.HexColor("#F9A825")
LAMBER = colors.HexColor("#FFF8E1")
GREY = colors.HexColor("#5F6B7A")
LGREY = colors.HexColor("#F3F5F8")
PURPLE = colors.HexColor("#6A1B9A")
LPURPLE = colors.HexColor("#F3E5F5")

# ---------- styles ----------
base = dict(fontName="Arial", fontSize=9.6, leading=13.4, textColor=colors.HexColor("#1B2430"))
S = {
    "body": ParagraphStyle("body", **base, spaceAfter=5),
    "small": ParagraphStyle("small", **{**base, "fontSize": 8.2, "leading": 10.8}),
    "cell": ParagraphStyle("cell", **{**base, "fontSize": 8.6, "leading": 11.2}),
    "cellb": ParagraphStyle("cellb", **{**base, "fontName": "Arial-Bold", "fontSize": 8.6, "leading": 11.2, "textColor": colors.white}),
    "h1": ParagraphStyle("h1", fontName="Arial-Bold", fontSize=17, leading=21, textColor=NAVY, spaceBefore=4, spaceAfter=8),
    "h2": ParagraphStyle("h2", fontName="Arial-Bold", fontSize=12.2, leading=15.5, textColor=BLUE, spaceBefore=9, spaceAfter=4),
    "h3": ParagraphStyle("h3", fontName="Arial-Bold", fontSize=10.4, leading=13.5, textColor=NAVY, spaceBefore=6, spaceAfter=3),
    "bullet": ParagraphStyle("bullet", **base, leftIndent=13, bulletIndent=3, spaceAfter=2.5),
    "code": ParagraphStyle("code", fontName="Consolas", fontSize=7.7, leading=9.8, textColor=colors.HexColor("#0D2238"),
                           backColor=LGREY, borderPadding=6, leftIndent=4, rightIndent=4, spaceBefore=4, spaceAfter=8),
    "toc": ParagraphStyle("toc", **{**base, "fontSize": 10.2, "leading": 15.5}),
}


def P(t, st="body"):
    return Paragraph(t, S[st])


def bullets(items, st="bullet"):
    return [Paragraph(i, S[st], bulletText="•") for i in items]


def h1(t):
    return P(t, "h1")


def h2(t):
    return P(t, "h2")


def h3(t):
    return P(t, "h3")


def mono(t):
    return "<font name='Consolas'>%s</font>" % t


def table(rows, widths, header=True, zebra=True, head_bg=NAVY):
    data = []
    for r_i, row in enumerate(rows):
        data.append([Paragraph(c, S["cellb"] if (header and r_i == 0) else S["cell"]) if isinstance(c, str) else c for c in row])
    t = Table(data, colWidths=widths, repeatRows=1 if header else 0)
    style = [
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#C9D3E0")),
        ("LEFTPADDING", (0, 0), (-1, -1), 5), ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 3.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
    ]
    if header:
        style.append(("BACKGROUND", (0, 0), (-1, 0), head_bg))
    if zebra:
        for i in range(1 if header else 0, len(data)):
            if i % 2 == 0:
                style.append(("BACKGROUND", (0, i), (-1, i), LGREY))
    t.setStyle(TableStyle(style))
    return t


def section_rows(t, rows):
    """Turn rows whose 2nd cell is empty into full-width section headers."""
    ts = []
    for i, r in enumerate(rows):
        if i > 0 and r[1] == "":
            ts += [("SPAN", (0, i), (-1, i)), ("BACKGROUND", (0, i), (-1, i), LIGHT)]
    t.setStyle(TableStyle(ts))
    return t


def callout(title, body_paras, bg=LIGHT, edge=BLUE):
    inner = [Paragraph("<b>%s</b>" % title, ParagraphStyle("ct", **{**base, "textColor": edge, "fontSize": 10.5, "leading": 14}))]
    inner += body_paras
    t = Table([[inner]], colWidths=[170 * mm])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), bg),
        ("LINEBEFORE", (0, 0), (0, -1), 3.5, edge),
        ("LEFTPADDING", (0, 0), (-1, -1), 10), ("RIGHTPADDING", (0, 0), (-1, -1), 10),
        ("TOPPADDING", (0, 0), (-1, -1), 7), ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]))
    return t


def code(txt):
    return KeepTogether([Preformatted(txt, S["code"])])


def brk():
    return CondPageBreak(95 * mm)


# ---------- drawing helpers ----------
def box(d, x, y, w, h, text, fill=LIGHT, stroke=BLUE, fc=NAVY, fs=7.4, bold=False):
    d.add(Rect(x, y, w, h, rx=4, ry=4, fillColor=fill, strokeColor=stroke, strokeWidth=0.9))
    lines = text.split("\n")
    total = len(lines) * (fs + 1.6)
    yy = y + h / 2 + total / 2 - fs + 0.5
    for ln in lines:
        d.add(String(x + w / 2, yy, ln, fontName="Arial-Bold" if bold else "Arial", fontSize=fs, fillColor=fc, textAnchor="middle"))
        yy -= fs + 1.6


def arrow(d, x1, y1, x2, y2, col=GREY):
    d.add(Line(x1, y1, x2, y2, strokeColor=col, strokeWidth=1.1))
    a = math.atan2(y2 - y1, x2 - x1)
    s = 5
    p1 = (x2 - s * math.cos(a - 0.45), y2 - s * math.sin(a - 0.45))
    p2 = (x2 - s * math.cos(a + 0.45), y2 - s * math.sin(a + 0.45))
    d.add(Polygon([x2, y2, p1[0], p1[1], p2[0], p2[1]], fillColor=col, strokeColor=col))


def label(d, x, y, t, col=GREY, fs=6.6, bold=True):
    d.add(String(x, y, t, fontName="Arial-Bold" if bold else "Arial", fontSize=fs, fillColor=col, textAnchor="middle"))


def architecture_diagram():
    d = Drawing(482, 312)
    # device
    d.add(Rect(2, 18, 140, 282, rx=6, ry=6, fillColor=colors.HexColor("#F7F9FC"), strokeColor=NAVY, strokeWidth=1))
    label(d, 72, 288, "SENTRICS HELMET DEVICE", NAVY, 8)
    box(d, 12, 244, 56, 30, "IMU\nMPU6050")
    box(d, 76, 244, 56, 30, "Temp\nDS18B20")
    box(d, 12, 204, 56, 30, "SOS\nbutton", fill=LRED, stroke=RED, fc=RED)
    box(d, 76, 204, 56, 30, "Cancel\nbutton")
    box(d, 44, 166, 56, 28, "Mic INMP441\n\"Hey Sentrics\"", fill=LPURPLE, stroke=PURPLE, fc=PURPLE, fs=6.8)
    box(d, 22, 104, 100, 50, "XIAO ESP32S3\nBLE 5 · 8 MB PSRAM\nLiPo charging", fill=NAVY, stroke=NAVY, fc=colors.white, bold=True, fs=7.2)
    box(d, 12, 34, 56, 34, "Buzzer\n(alarm)")
    box(d, 76, 34, 56, 34, "LiPo 500 mAh\n+ switch")
    arrow(d, 40, 204, 60, 194)
    arrow(d, 104, 204, 86, 194)
    arrow(d, 40, 244, 40, 234)
    arrow(d, 104, 244, 104, 234)
    arrow(d, 72, 166, 72, 154)
    arrow(d, 50, 104, 40, 68)
    arrow(d, 94, 104, 104, 68)
    # phone
    d.add(Rect(170, 18, 150, 282, rx=6, ry=6, fillColor=colors.HexColor("#F7F9FC"), strokeColor=BLUE, strokeWidth=1))
    label(d, 245, 288, "ANDROID APP (React Native + Expo)", BLUE, 7.4)
    box(d, 180, 246, 130, 28, "BLE link (react-native-ble-plx)\n1 device = 1 phone")
    box(d, 180, 206, 130, 30, "Ride engine: GPS speed,\ncrash fusion, overspeed")
    box(d, 180, 160, 130, 36, "ALERT ENGINE (Kotlin module)\nAuto-SMS · Auto-call\nfull-screen alarm", fill=LRED, stroke=RED, fc=RED)
    box(d, 180, 118, 130, 32, "SENTRICS AI assistant\nspeech → LLM tools → voice")
    box(d, 180, 76, 130, 32, "Home dashboard · Maps\nRider · Bike · History")
    box(d, 180, 30, 130, 34, "Foreground service\n(keeps ride alive in pocket)", fill=LGREY, stroke=GREY, fc=GREY)
    arrow(d, 122, 140, 180, 258, BLUE)
    label(d, 158, 178, "BLE", BLUE, 7)
    # cloud
    box(d, 350, 222, 128, 62, "EMERGENCY CONTACTS\nSMS + phone call\n(from rider's own SIM,\nno internet needed)", fill=LGREEN, stroke=GREEN, fc=GREEN)
    box(d, 350, 126, 128, 76, "SUPABASE\nAuth · Postgres + RLS\nclaim_device (1 owner)\nRealtime (live location)\nEdge Function (AI key)", fill=LIGHT, stroke=BLUE)
    box(d, 350, 70, 128, 40, "Live-tracking web page\n(link inside SOS SMS)", fill=LIGHT, stroke=BLUE)
    box(d, 350, 22, 128, 34, "Claude API (LLM)\n+ Google Maps SDK", fill=LGREY, stroke=GREY, fc=GREY)
    arrow(d, 310, 178, 350, 252, RED)
    label(d, 414, 209, "SMS + call via cellular (no internet)", RED, 6.2)
    arrow(d, 310, 134, 350, 158, BLUE)
    label(d, 335, 122, "internet", BLUE, 6.6)
    arrow(d, 414, 126, 414, 110, BLUE)
    arrow(d, 414, 70, 414, 56, GREY)
    # rider headset
    return d


def sos_state_diagram():
    d = Drawing(482, 150)
    bw, bh, y = 84, 46, 78
    xs = [0, 99, 198, 297, 396]
    names = ["IDLE / RIDING", "COUNTDOWN\nSOS: 5 s\nCrash: 15 s", "SENDING\nGPS fix → SMS to\nall contacts", "EMERGENCY\nACTIVE\nauto-call + live loc.", "RESOLVED\n(rider marks safe)"]
    fills = [LGREY, LAMBER, LRED, LRED, LGREEN]
    strokes = [GREY, AMBER, RED, RED, GREEN]
    for x, n, f, s in zip(xs, names, fills, strokes):
        box(d, x + 2, y, bw, bh, n, fill=f, stroke=s, fc=NAVY, fs=7.1)
    labels = ["SOS hold 2 s /\ncrash detected", "timer ends", "SMS queued", "I'm safe"]
    for i in range(4):
        arrow(d, xs[i] + bw + 2, y + bh / 2, xs[i + 1] + 2, y + bh / 2, NAVY)
        for k, ln in enumerate(labels[i].split("\n")):
            label(d, xs[i] + bw + 9, y + bh + 10 - k * 8, ln, GREY, 6.3, False)
    d.add(Line(141, y, 141, 30, strokeColor=GREEN, strokeWidth=1.1))
    d.add(Line(141, 30, 44, 30, strokeColor=GREEN, strokeWidth=1.1))
    arrow(d, 44, 30, 44, y, GREEN)
    label(d, 92, 18, "CANCEL button / in-app cancel → no SMS sent", GREEN, 7, False)
    d.add(Line(240, y, 240, 40, strokeColor=AMBER, strokeWidth=1))
    label(d, 320, 30, "SMS failed (no signal/balance) → retry every 30 s + show status", colors.HexColor("#8A6D00"), 7, False)
    return d


def power_diagram():
    d = Drawing(482, 120)
    box(d, 4, 40, 92, 44, "LiPo 3.7 V\n500 mAh (503035)\nwith protection PCB", fill=LAMBER, stroke=AMBER, fc=NAVY, fs=7)
    box(d, 130, 64, 70, 26, "Slide switch", fill=LGREY, stroke=GREY, fc=NAVY)
    box(d, 250, 30, 120, 70, "XIAO ESP32S3\nBAT+ / BAT− pads\n(built-in charger,\nCHG LED)\nUSB-C = run + charge", fill=NAVY, stroke=NAVY, fc=colors.white, fs=7)
    box(d, 400, 40, 78, 44, "Divider\n2 × 100 kΩ\n→ D0 / A0", fill=LIGHT, stroke=BLUE, fs=7)
    arrow(d, 96, 74, 130, 77, RED)
    arrow(d, 200, 77, 250, 77, RED)
    label(d, 225, 82, "BAT+ (red)", RED, 6.4)
    arrow(d, 96, 50, 250, 50, NAVY)
    label(d, 170, 54, "BAT− (black)", NAVY, 6.4)
    arrow(d, 370, 66, 400, 62, BLUE)
    label(d, 240, 10, "Plug USB-C → board runs and charges the battery.  Unplug → runs from the battery automatically.", GREY, 7, False)
    return d


# ---------- page decorations ----------
def on_cover(c, doc):
    w, h = A4
    c.setFillColor(NAVY)
    c.rect(0, 0, w, h, fill=1, stroke=0)
    c.setFillColor(BLUE)
    c.rect(0, h * 0.43, w, 3, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("Arial-Bold", 50)
    c.drawString(25 * mm, h - 80 * mm, "SENTRICS")
    c.setFont("Arial", 14.5)
    c.setFillColor(colors.HexColor("#9CC3F5"))
    c.drawString(25 * mm, h - 92 * mm, "Smart Helmet Safety Device  ·  Android App  ·  Sentrics AI Assistant")
    c.setFillColor(colors.white)
    c.setFont("Arial-Bold", 20)
    c.drawString(25 * mm, h - 118 * mm, "Product Requirements Document")
    c.drawString(25 * mm, h - 128 * mm, "& Implementation Plan")
    c.setFont("Arial", 10.5)
    c.setFillColor(colors.HexColor("#C9D6E8"))
    y = h * 0.43 - 18 * mm
    for ln in ["Version %s  ·  %s" % (VERSION, DATE),
               "Hardware: Seeed XIAO ESP32S3 (plain, not Sense) + INMP441 mic + MPU6050 + DS18B20 + SOS/Cancel + buzzer",
               "App: Android only · React Native + Expo SDK 58 (Expo Go for UI, APK for native features)",
               "Backend: Supabase  ·  Link: Bluetooth Low Energy  ·  AI: \"Sentrics\"",
               "Core feature: SOS button → automatic SMS with location + auto-call from the rider's SIM",
               "Reference concept: \"Rakshak One\" poster (MSBTE K-Scheme, 6th Sem, Computer Engg.)"]:
        c.drawString(25 * mm, y, ln)
        y -= 7 * mm
    c.setFillColor(RED)
    c.roundRect(25 * mm, 26 * mm, 34 * mm, 12 * mm, 6, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("Arial-Bold", 14)
    c.drawCentredString(42 * mm, 30 * mm, "SOS")
    c.setFillColor(colors.HexColor("#33465F"))
    c.roundRect(63 * mm, 26 * mm, 14 * mm, 12 * mm, 6, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.drawCentredString(70 * mm, 30 * mm, "X")
    c.setFont("Arial-Italic", 11)
    c.setFillColor(colors.HexColor("#9CC3F5"))
    c.drawString(83 * mm, 30 * mm, "Think smart. Ride safe.")


def on_page(c, doc):
    w, h = A4
    c.setStrokeColor(colors.HexColor("#C9D3E0"))
    c.setLineWidth(0.5)
    c.line(20 * mm, h - 14 * mm, w - 20 * mm, h - 14 * mm)
    c.setFont("Arial-Bold", 8)
    c.setFillColor(NAVY)
    c.drawString(20 * mm, h - 12 * mm, "SENTRICS")
    c.setFont("Arial", 8)
    c.setFillColor(GREY)
    c.drawRightString(w - 20 * mm, h - 12 * mm, "PRD & Implementation Plan · v%s" % VERSION)
    c.line(20 * mm, 14 * mm, w - 20 * mm, 14 * mm)
    c.drawString(20 * mm, 9.5 * mm, "Student project documentation")
    c.drawRightString(w - 20 * mm, 9.5 * mm, "Page %d" % doc.page)


# =====================================================================
story = [NextPageTemplate("main"), PageBreak()]

story.append(h1("Contents"))
for t in ["1. Executive summary &amp; final decisions", "2. Problem, objectives &amp; users", "3. Scope (v1) and changes from the poster",
          "4. <b>SMS feasibility research — the core feature</b>", "5. Expo Go vs APK: what works where",
          "6. Functional requirements", "7. Non-functional requirements", "8. System architecture &amp; why Bluetooth (not Wi-Fi)",
          "9. Hardware: board choice, parts, pins, power &amp; battery", "10. Firmware design", "11. Android app design (React Native + Expo)",
          "12. Core flows: SOS, crash, overspeed, overheat", "13. Sentrics AI voice assistant &amp; \"Hey Sentrics\" mic",
          "14. Supabase backend (reusing AgriSense)", "15. Cost: free vs paid", "16. Tools that make the build easier",
          "17. Implementation plan (phases &amp; milestones)", "18. Test plan", "19. Honest confidence check, risks &amp; mitigations",
          "20. Future roadmap (v2)", "Appendix: research sources"]:
    story.append(P(t, "toc"))
story.append(PageBreak())

# ---------------- 1
story.append(h1("1. Executive summary & final decisions"))
story.append(P("<b>Sentrics</b> is a small device (about 70 × 35 × 18–22 mm) that clips onto any motorcycle helmet, paired over <b>Bluetooth</b> with an "
               "<b>Android app</b> and a voice assistant also called <b>Sentrics</b>. The device senses crashes, tilt and temperature, has SOS and Cancel buttons, "
               "a buzzer, and a microphone for the wake word <b>\"Hey Sentrics\"</b>. The rider's phone does everything heavy — GPS, speed, maps, SMS, calls, "
               "internet and AI — which keeps the device cheap (≈ ₹1,700–2,500) and simple."))
story += bullets([
    "<b>SOS → automatic SMS + call:</b> hold SOS 2 s → 5 s cancellable countdown → every emergency contact gets an SMS with the live location from the "
    "<b>rider's own SIM</b> (free, no internet) → the first contact is called automatically.",
    "<b>Accident detection:</b> high-g impact or helmet upside down, confirmed by a sudden GPS speed drop → 15 s alarm (Cancel stops it) → SOS flow.",
    "<b>Overspeed guard:</b> beep + voice \"slow down\"; if ignored, contacts get an SMS.",
    "<b>Device health:</b> overheating alarm (sensor on the battery) and battery % on the dashboard.",
    "<b>Sentrics AI:</b> \"Hey Sentrics\" on the helmet (or Cancel double-press) → \"call Ankul\" places a real call; also sends location, navigates, answers questions.",
    "<b>Dashboard:</b> live speed, map, rider, bike, device status, ride history. <b>One device ↔ one phone.</b>",
])
story.append(Spacer(1, 4))
story.append(table([
    ["Decision", "Final choice", "Reason"],
    ["Platform", "Android only (v1)", "Only Android allows automatic SMS and calls"],
    ["App framework", "React Native + Expo <b>SDK 58</b> (expo 58.0.7)", "Same stack as AgriSense; Expo Go for UI, APK (EAS Build) for native features"],
    ["Backend", "Supabase", "Already used in AgriSense; free tier; reuse claim_device"],
    ["Device ↔ phone link", "Bluetooth Low Energy", "No Wi-Fi on a bike; 24 h+ battery vs 3–4 h on Wi-Fi; SOS works without internet"],
    ["Board", "Seeed XIAO ESP32S3 — <b>plain version, NOT the Sense</b> (≈ ₹749)", "8 MB PSRAM for wake word, built-in LiPo charger, external antenna, tiny. The Sense (camera + mic board) is not used: dearer and thicker"],
    ["Microphone", "Separate INMP441 I2S module (≈ ₹150–250)", "\"Hey Sentrics\" wake word on the helmet (replaces the Sense's built-in mic)"],
    ["Battery", "3.7 V LiPo 500 mAh, 503035, with protection PCB", "Fits the case; charged by the XIAO over USB-C"],
    ["SMS", "Rider's own SIM via Android SmsManager", "Free, no internet, no gateway, fully automatic"],
    ["AI name", "\"Sentrics\"", "Product and assistant share the name"],
    ["Call audio", "Rider's Bluetooth earphones / helmet headset", "Android routes call audio only to a real Bluetooth headset"],
], [32 * mm, 58 * mm, 80 * mm]))
story.append(Spacer(1, 6))
story.append(callout("Feasibility verdict for the main feature",
                     [P("<b>YES — automatic SOS SMS works on Android</b> using the official " + mono("SmsManager") + " API with the " + mono("SEND_SMS") + " permission. "
                        "The SMS is sent silently from the rider's SIM with no tap and no internet. It works in the <b>APK</b> (Expo development/production build), "
                        "<b>not inside Expo Go</b>. Three hurdles, all solvable: a one-time \"Allow restricted settings\" step for side-loaded APKs (Android 13+), "
                        "the Google Play SMS policy (has an emergency-alert exception), and phone brands that kill background apps. Proven first in Phase 0.")],
                     bg=LGREEN, edge=GREEN))
story.append(PageBreak())

# ---------------- 2
story.append(h1("2. Problem, objectives & users"))
story.append(h2("2.1 Problem"))
story.append(P("Two-wheeler riders account for the largest share of road-accident deaths in India. After a crash the first minutes matter most, but an injured "
               "rider often cannot call for help and family learns late. Smart helmets are expensive and replace the rider's helmet; most riders will not buy one."))
story.append(h2("2.2 Objectives"))
story += bullets([
    "Turn any regular helmet into a connected safety helmet with a low-cost clip-on device.",
    "Send an emergency SMS with location within seconds of an SOS press or detected crash — even without mobile internet.",
    "Warn about overspeeding and inform family if ignored.",
    "Hands-free phone use (calls, location, navigation) through the Sentrics voice assistant.",
    "Hardware under ₹3,000, buildable by a diploma team in one semester.",
])
story.append(h2("2.3 Target users"))
story.append(table([
    ["User", "Needs"],
    ["Daily commuter / student rider", "Peace of mind for family, SOS, hands-free calls, simple app"],
    ["Delivery / gig rider", "Long hours, overspeed warnings, quick SOS, low battery drain"],
    ["Emergency contact", "Receives SMS + call + live-location link; needs nothing installed"],
], [60 * mm, 110 * mm]))
story.append(h2("2.4 Success metrics (v1)"))
story += bullets([
    "SOS → first SMS received ≤ 10 s after the countdown (with network signal).",
    "100% SOS success with screen locked / app in background on 3 test phones.",
    "Crash detection ≥ 90% on drop tests; ≤ 1 false alarm per 5 h of riding.",
    "\"Sentrics, call &lt;name&gt;\" correct in ≥ 9 of 10 attempts; \"Hey Sentrics\" detected in ≥ 8 of 10 attempts at rest.",
    "Device battery ≥ 4 h with always-on wake word, ≥ 16 h without; BLE reconnects within 10 s.",
])

story.append(brk())
# ---------------- 3
story.append(h1("3. Scope (v1) and changes from the poster"))
story.append(table([
    ["Item", "Poster concept", "Sentrics v1", "Why"],
    ["GPS module", "In device", "Phone GPS", "Phone already has accurate GPS and speed"],
    ["4G LTE + SIM", "In device", "Phone SIM (SMS/call)", "Saves ≈ ₹1,800 + data plan"],
    ["Microphone", "In device", "In device (INMP441) for \"Hey Sentrics\"", "Wake word on the helmet"],
    ["Speakers", "In device", "Rider's BT earphones / helmet headset", "Call audio needs a real Bluetooth headset"],
    ["IMU, temp, 2 buttons, buzzer", "In device", "In device", "Core sensing + alarm"],
    ["Wi-Fi link", "—", "Bluetooth (BLE)", "Battery life, no hotspot, offline SOS"],
    ["Hardware cost", "₹5,550", "≈ ₹1,700–2,500", "GPS/LTE/speakers removed"],
], [30 * mm, 26 * mm, 50 * mm, 64 * mm]))
story.append(h2("3.1 In scope (v1)"))
story += bullets([
    "Device: IMU crash/tilt, temperature, SOS &amp; Cancel, buzzer, mic wake word, LiPo + USB-C charging, BLE.",
    "App (Android, React Native + Expo): onboarding &amp; permissions, pairing (1 device ↔ 1 phone), dashboard, map, rider &amp; bike profile, "
    "up to 5 emergency contacts, SOS / crash / overspeed / overheat alerts, auto-SMS + auto-call, live-location link, ride history, settings.",
    "Sentrics AI: call-by-name, send location, navigation, speed/status, general Q&amp;A.",
    "Supabase: auth, database, device ownership, live location, AI proxy.",
])
story.append(h2("3.2 Out of scope (v1)"))
story += bullets([
    "iOS app (iOS blocks automatic SMS/calls). SIM/LTE in the device. Camera. Helmet-worn detection. Automatic WhatsApp (not possible for free).",
])
story.append(h2("3.3 Assumptions"))
story += bullets([
    "Rider has an Android 10+ phone with an active SIM that can send SMS; Bluetooth and location stay on while riding.",
    "For the college demo the app is installed as an APK built with EAS; Play Store publishing is optional.",
    "Login uses email OTP or Google sign-in (free on Supabase).",
])
story.append(brk())

# ---------------- 4
story.append(h1("4. SMS feasibility research — the core feature"))
story.append(P("<b>Question:</b> can the app send an SMS to the emergency contacts automatically when the helmet's SOS button is pressed, without the rider touching the phone?"))
story.append(callout("Answer: YES — with known, manageable conditions",
                     [P("Android's public API " + mono("SmsManager.sendTextMessage()") + " / " + mono("sendMultipartTextMessage()") + " sends an SMS directly through "
                        "the phone's cellular radio. The official reference says it only requires the " + mono("SEND_SMS") + " permission. Once granted during setup, "
                        "the app can send SMS at any time with no confirmation screen, no Messages app, no internet and no paid gateway — from the rider's own SIM.")],
                     bg=LGREEN, edge=GREEN))
story.append(h2("4.1 How it works, step by step"))
story += bullets([
    "<b>1. Button:</b> rider holds SOS 2 s → ESP32 sends " + mono("button_event = SOS_LONG") + " over BLE (≈ 50–150 ms).",
    "<b>2. Background:</b> while the helmet is linked, the app runs an Android <b>foreground service</b> (permanent \"Helmet connected, SOS ready\" notification), so the SOS button works with the screen off, even with no ride started. A ride adds GPS, speed and crash detection.",
    "<b>3. Countdown:</b> siren + full-screen alert + device beeps for 5 s. Cancel (helmet or screen) aborts.",
    "<b>4. Location:</b> latest GPS fix from the ride, or a fresh one (at most 5 s).",
    "<b>5. Send:</b> " + mono("sendMultipartTextMessage()") + " to every contact, with sent/delivered callbacks.",
    "<b>6. Call:</b> the first contact is dialled automatically (" + mono("ACTION_CALL") + " + " + mono("CALL_PHONE") + ").",
    "<b>7. Follow-up:</b> live location uploads to Supabase when internet is available; the SMS link opens a live-tracking page.",
])
story.append(h3("Example SOS SMS (plain text, no emoji — keeps it to 1–2 SMS parts)"))
story.append(code("SOS ALERT - SENTRICS\nAnkul needs help! SOS pressed at 21:44.\nLocation: https://maps.google.com/?q=19.07611,72.87750\nLive: https://sentrics.app/t/8KQ2X\nBlood group: B+  Bike: MH01AB1234\nThis is an automatic message."))
story.append(h2("4.2 Hurdles found — and how we handle each"))
story.append(table([
    ["#", "Hurdle (research finding)", "Impact", "Our solution"],
    ["1", "<b>SEND_SMS is a dangerous, hard-restricted permission</b> (Android API reference).", "Rider must grant it once.", "Onboarding screen explains why and asks for it."],
    ["2", "<b>Restricted settings for side-loaded apps</b> (Android 13+, extended to SMS in Android 15): blocked until the user enables <i>\"Allow restricted settings\"</i>.",
     "One extra manual step for the APK.", "Guided steps: try to grant → App info → three-dot menu → Allow restricted settings → grant SMS. Not needed for Play installs."],
    ["3", "<b>Google Play policy</b> restricts SEND_SMS but lists the exception <i>\"Physical safety/emergency alerts to send SMS\"</i> (subject to review).",
     "Only if publishing on Play.", "Request only SEND_SMS, submit the Permissions Declaration Form, privacy policy, in-app disclosure."],
    ["4", "<b>Background limits</b> (typed foreground services from Android 14).", "App could stop in the pocket.", "Foreground service (location + connectedDevice) while the helmet is linked or a ride is on; SMS sent while it runs."],
    ["5", "<b>OEM battery killers</b> (Xiaomi, Oppo, Vivo, Realme, some Samsung).", "Service killed after minutes.", "Onboarding: disable battery optimisation, enable Autostart; warning if killed."],
    ["6", "<b>Android SMS rate monitor</b> (≈ 30 SMS / 30 min triggers a prompt).", "Could block bulk sends.", "Max 5 contacts × 2 parts per SOS; overspeed SMS max 1 / 10 min."],
    ["7", "<b>Dual-SIM phones</b>", "Wrong SIM may be used.", "Rider picks the SOS SIM; SmsManager for that subscription."],
    ["8", "<b>No signal / no balance</b>", "SMS can fail.", "Per-contact sent/failed status; retry every 30 s; also post to Supabase if online."],
    ["9", "<b>Expo Go cannot send SMS automatically</b> (" + mono("expo-sms") + " only opens the Messages app).", "Can't test in Expo Go.", "Native Kotlin Expo module in the APK; Expo Go uses a fallback (Section 5)."],
], [7 * mm, 62 * mm, 33 * mm, 68 * mm]))
story.append(P("<b>India DLT note:</b> DLT registration applies to commercial bulk SMS through gateways. Sentrics sends normal person-to-person SMS from the rider's SIM, "
               "so DLT is not needed. Plan limits (often 100 SMS/day) are far above our usage.", "small"))
story.append(h2("4.3 Implementation: a small local Expo module in Kotlin"))
story.append(P("Created with " + mono("npx create-expo-module@latest --local sentrics-native") + ". It is compiled into the APK by EAS Build; no Android Studio needed on the PC."))
story.append(code(
"""// modules/sentrics-native/android/.../SentricsNativeModule.kt
class SentricsNativeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SentricsNative")

    AsyncFunction("sendSms") { numbers: List<String>, text: String ->
      val ctx = appContext.reactContext ?: throw Exception("no context")
      val sms = if (Build.VERSION.SDK_INT >= 31) ctx.getSystemService(SmsManager::class.java)
                else @Suppress("DEPRECATION") SmsManager.getDefault()
      val parts = sms.divideMessage(text)
      numbers.forEach { sms.sendMultipartTextMessage(it, null, parts, null, null) } // no UI
      true
    }

    Function("call") { number: String ->
      val ctx = appContext.reactContext ?: throw Exception("no context")
      ctx.startActivity(Intent(Intent.ACTION_CALL, Uri.parse("tel:$number"))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))                               // direct call
    }
  }
}"""))
story.append(code(
"""// app/lib/alerts.ts  - one function, works in Expo Go (fallback) and in the APK (real)
import Constants from 'expo-constants';
export const IS_EXPO_GO = Constants.executionEnvironment === 'storeClient';

export async function sendSOS(numbers: string[], text: string) {
  if (IS_EXPO_GO) {                       // testing only: opens Messages, user taps Send
    const SMS = require('expo-sms');
    return SMS.sendSMSAsync(numbers, text);
  }
  const { SentricsNative } = require('../modules/sentrics-native');
  return SentricsNative.sendSms(numbers, text);   // APK: silent, automatic
}"""))
story.append(h2("4.4 Phase 0 proof-of-concept (week 1)"))
story += bullets([
    "Build a one-screen Expo app (SOS button + countdown + Kotlin module + foreground service); build the APK with EAS.",
    "Install on 3 phones (e.g. Samsung, Redmi, an Android 15/16 phone) and complete the restricted-settings step.",
    "Pass: SMS arrives on a second phone with (a) app open, (b) app in background, (c) screen locked 10 min, (d) mobile data OFF, (e) dual-SIM SIM 2.",
    "Then connect the ESP32 SOS button over BLE and repeat (c). Measure trigger → SMS time (target ≤ 10 s).",
])

story.append(brk())
# ---------------- 5
story.append(h1("5. Expo Go vs APK: what works where"))
story.append(P("You build most of the app in <b>Expo Go</b> (fast, no build needed). Native features are compiled into the <b>APK</b> by EAS Build "
               "and work there. A single check (" + mono("IS_EXPO_GO") + ") keeps Expo Go from crashing and uses fake data or fallbacks."))
story.append(table([
    ["Feature", "Expo Go", "APK (EAS build)", "In Expo Go use..."],
    ["Screens, navigation, login, Supabase, profile", "Works", "Works", "—"],
    ["Map (react-native-maps) and GPS speed (expo-location)", "Works", "Works", "—"],
    ["AI voice replies (expo-speech)", "Works", "Works", "—"],
    ["Automatic SOS SMS", "No", "Works", "expo-sms composer (manual Send)"],
    ["Auto-call / \"call Ankul\"", "No", "Works", "Open dialer (Linking tel:)"],
    ["Bluetooth to the helmet (react-native-ble-plx)", "No", "Works", "Fake device that emits speed/tilt/buttons"],
    ["Speech recognition (expo-speech-recognition)", "No", "Works", "Typed text box"],
    ["Ride foreground service / background", "Limited", "Works", "Keep app open while testing"],
], [62 * mm, 20 * mm, 28 * mm, 60 * mm]))
story.append(P("<b>Rule:</b> build one APK in week 1 for the SMS test, then rebuild only when native code changes. Day-to-day UI work stays in Expo Go."))

story.append(brk())
# ---------------- 6
story.append(h1("6. Functional requirements"))
story.append(P("Priority: <b>M</b> = must (v1), <b>S</b> = should, <b>C</b> = could."))
frs = [
    ["ID", "Requirement", "Pri."],
    ["<b>Device</b>", "", ""],
    ["FR-01", "Device samples the IMU at 100 Hz and reports impact (g), tilt and orientation over BLE.", "M"],
    ["FR-02", "Detects impact above a threshold (default 5 g) and upside-down (tilt &gt; 120° for 2 s) and raises an event.", "M"],
    ["FR-03", "Reads temperature every 5 s; above 60 °C (configurable) it chirps and reports an overheat event.", "M"],
    ["FR-04", "SOS: hold 2 s = SOS. Cancel: press = cancel alarm/SOS/call; double-press = open Sentrics AI.", "M"],
    ["FR-05", "Buzzer patterns: crash countdown, SOS countdown, overspeed, overheat, low battery, find-my-device.", "M"],
    ["FR-06", "Reports battery % and charging state; status LED shows connected / disconnected / alert.", "M"],
    ["FR-07", "Mic listens for \"Hey Sentrics\" on the device and sends a WAKE event to the app.", "M"],
    ["FR-08", "If BLE is disconnected during a crash/SOS, the device keeps beeping and reports the event on reconnection.", "S"],
    ["<b>Pairing</b>", "", ""],
    ["FR-09", "A device bonds to one phone only; it stores the phone's bond in NVS and rejects others.", "M"],
    ["FR-10", "Supabase " + mono("claim_device") + " gives each device_id one owner; max 1 device per account.", "M"],
    ["FR-11", "Holding both buttons 10 s factory-resets the device (clears bond).", "M"],
    ["<b>Home &amp; profile</b>", "", ""],
    ["FR-12", "Dashboard: live speed, map, device status (connection, battery, temperature, tilt), rider card, bike card, ride controls, SOS, Sentrics mic.", "M"],
    ["FR-13", "Rider profile: name, photo, blood group, medical notes. Bike: model, registration, colour.", "M"],
    ["FR-14", "Up to 5 emergency contacts from the phone book; one primary (gets the auto-call).", "M"],
    ["<b>SOS &amp; crash</b>", "", ""],
    ["FR-15", "SOS (helmet or app): 5 s countdown → SMS to all contacts with location + live link → auto-call primary.", "M"],
    ["FR-16", "Crash = device event + speed context (&gt; 15 km/h within 5 s and now &lt; 5 km/h, or motionless 10 s) → 15 s alarm → FR-15.", "M"],
    ["FR-17", "Per-contact SMS status (sent / failed) with retry every 30 s for 5 min.", "M"],
    ["FR-18", "Live-location sharing for 60 min after an alert via a tokenised web link.", "S"],
    ["FR-19", "\"I'm safe\" sends a follow-up SMS and ends the emergency.", "M"],
    ["<b>Overspeed &amp; health</b>", "", ""],
    ["FR-20", "Rider speed limit (default 60 km/h). Above it 5 s → beep + voice \"slow down\".", "M"],
    ["FR-21", "Continued 30 s or 3 warnings in 10 min → SMS to contacts; max 1 per 10 min.", "M"],
    ["FR-22", "Overheat and low-battery warnings in the app.", "M"],
    ["<b>Sentrics AI</b>", "", ""],
    ["FR-23", "Opened by \"Hey Sentrics\" (helmet mic), Cancel double-press, or the app mic button; replies by voice.", "M"],
    ["FR-24", "\"Call &lt;name&gt;\" fuzzy-matches the phone book, confirms by voice if ambiguous, and dials automatically.", "M"],
    ["FR-25", "Tools: send location, start navigation, speed, device status, trigger/cancel SOS, last alert.", "M"],
    ["FR-26", "General Q&amp;A via the LLM; \"call X\", \"SOS\", \"cancel\" work offline.", "S"],
    ["<b>History</b>", "", ""],
    ["FR-27", "Ride history (distance, duration, top/avg speed, route) and alert log in Supabase.", "S"],
]
story.append(section_rows(table(frs, [16 * mm, 142 * mm, 12 * mm]), frs))

story.append(brk())
# ---------------- 7
story.append(h1("7. Non-functional requirements"))
story.append(table([
    ["Area", "Requirement"],
    ["Latency", "Button → app ≤ 300 ms; countdown end → SMS handed to radio ≤ 3 s; SMS received ≤ 10 s (network dependent)."],
    ["Reliability", "SOS works with screen locked, app in background, no mobile data."],
    ["Device battery", "≥ 4 h with always-on wake word; ≥ 16 h without (button/phone wake). Wake word active only during a ride."],
    ["Phone battery", "Ride mode ≤ 8% per hour (GPS 1 Hz moving, 0.2 Hz stopped)."],
    ["BLE", "Auto-reconnect within 10 s; link-loss alert after 30 s."],
    ["Privacy &amp; security", "Supabase RLS on every table; expiring random live-tracking tokens; AI key only in an Edge Function; no secrets hard-coded in firmware."],
    ["Usability", "SOS reachable in one tap; critical flows usable by voice or helmet buttons."],
    ["Compatibility", "Android 10 (API 29) to Android 16; tested on ≥ 3 brands."],
    ["Robustness", "2 s hold for SOS; IMU fixed rigidly; IP54-style sealing target."],
], [32 * mm, 138 * mm]))

story.append(brk())
# ---------------- 8
story.append(KeepTogether([h1("8. System architecture & why Bluetooth (not Wi-Fi)"), architecture_diagram()]))
story += bullets([
    "<b>Device</b> senses, alarms and listens for the wake word. It never needs the internet.",
    "<b>Phone</b> fuses device events with GPS speed, decides alerts and owns all communication.",
    "<b>Emergency path</b> (red) uses only the cellular network — SMS + call — so SOS works with no data.",
    "<b>Cloud path</b> (blue) adds live tracking, history and the AI when internet exists.",
])
story.append(h2("8.1 Wi-Fi vs Bluetooth (decision)"))
story.append(table([
    ["", "Wi-Fi via phone hotspot (AgriSense style)", "Bluetooth Low Energy (chosen)"],
    ["Device battery (500 mAh)", "≈ 3–4 h (≈ 100 mA)", "16–26 h without always-on mic"],
    ["Phone battery", "Hotspot drains it fast", "Small drain"],
    ["Rider effort", "Turn hotspot on every ride (apps can't)", "None — auto reconnect"],
    ["SOS without internet", "Fails if routed through Supabase", "Works"],
    ["Expo Go", "Works (reads Supabase)", "Needs the APK"],
    ["Latency", "1–10 s via cloud", "≤ 0.3 s"],
], [38 * mm, 66 * mm, 66 * mm]))
story.append(P("The XIAO ESP32S3 supports both, so a quick Wi-Fi prototype reusing AgriSense code is possible, but the final device uses BLE."))

story.append(brk())
# ---------------- 9
story.append(h1("9. Hardware: board choice, parts, pins, power & battery"))
story.append(h2("9.1 Board comparison (ESP32-S3 boards in India under ₹1,000)"))
story.append(table([
    ["Board", "Price", "Flash / PSRAM", "LiPo charging", "Size", "Verdict"],
    ["<b>Seeed XIAO ESP32S3 (plain)</b>", "≈ ₹749", "8 MB / 8 MB", "Built in", "21 × 17.5 mm", "<b>Chosen</b> — best fit"],
    ["XIAO ESP32S3 Sense", "≈ ₹1,390–1,999", "8 MB / 8 MB", "Built in", "21 × 17.8 × 15 mm", "<b>Not used</b> — mic + camera board; dearer, thicker. We add an INMP441 instead"],
    ["ESP32-S3 SuperMini (HW-747)", "≈ ₹449", "4 MB / 2 MB", "Pads", "22.5 × 18 mm", "Budget option; weaker antenna"],
    ["Waveshare ESP32-S3-Zero N8R8", "≈ ₹969", "8 MB / 8 MB", "No", "tiny", "Needs extra charger"],
    ["ESP32-S3 N16R8 dual USB-C", "≈ ₹699–1,100", "16 MB / 8 MB", "No", "≈ 70 × 26 mm", "Desk prototyping only"],
], [42 * mm, 22 * mm, 24 * mm, 20 * mm, 26 * mm, 36 * mm]))
story.append(P("Why not the dual-USB board in the helmet: no charger, large, and the USB-serial chip, LEDs and typical clone regulator waste battery and can "
               "brown-out as the LiPo voltage drops.", "small"))
story.append(h2("9.2 Bill of materials"))
story.append(table([
    ["Part", "Model", "Purpose", "≈ Cost"],
    ["Microcontroller", "Seeed XIAO ESP32S3 — plain, <b>not Sense</b> (with its antenna attached)", "BLE 5, wake word, LiPo charging", "₹749–1,000"],
    ["Microphone", "INMP441 I2S MEMS module", "\"Hey Sentrics\"", "₹150–250"],
    ["IMU", "MPU6050", "Impact, tilt", "₹150–250"],
    ["Temperature", "DS18B20 (taped to the battery)", "Overheat", "₹80–150"],
    ["Buttons × 2", "12 mm tactile, red (SOS) + black (Cancel)", "Input", "₹30–60"],
    ["Buzzer", "Active 3–5 V piezo + NPN (2N2222/S8050) + 1 kΩ", "Alarms", "₹30–60"],
    ["Battery", "3.7 V LiPo 500 mAh, 503035, protection PCB", "Power", "₹150–250"],
    ["Power extras", "Slide switch, 2 × 100 kΩ (battery %), 4.7 kΩ (DS18B20)", "Power / sensing", "₹30–60"],
    ["Mechanical", "Perfboard, wires, 3D-printed case, helmet clip + 3M VHB", "Enclosure", "₹350–700"],
    ["<b>Device total</b>", "", "", "<b>≈ ₹1,700–2,500</b>"],
    ["Rider accessory", "Bluetooth earphones or helmet headset (if not owned)", "Call audio", "₹1,000–2,500"],
], [28 * mm, 70 * mm, 42 * mm, 30 * mm]))
story.append(h2("9.3 Pin map (XIAO ESP32S3 — all 11 pins used)"))
story.append(table([
    ["XIAO pin", "GPIO", "Connected to", "Notes"],
    ["D0 / A0", "GPIO1", "Battery divider (2 × 100 kΩ)", "ADC, read every 60 s"],
    ["D1", "GPIO2", "SOS button → GND", "INPUT_PULLUP, wake source"],
    ["D2", "GPIO3", "Cancel button → GND", "INPUT_PULLUP, wake source"],
    ["D3", "GPIO4", "Buzzer via NPN transistor", "LEDC tone patterns"],
    ["D4 / D5", "GPIO5 / GPIO6", "MPU6050 SDA / SCL", "I2C 400 kHz"],
    ["D6", "GPIO43", "DS18B20 data + 4.7 kΩ pull-up", "OneWire"],
    ["D7", "GPIO44", "MPU6050 INT (optional)", "Wake-on-motion"],
    ["D8 / D9 / D10", "GPIO7 / 8 / 9", "INMP441 SCK / WS / SD", "I2S, 16 kHz mono; L/R pin → GND"],
    ["On-board LED", "GPIO21", "Status LED (light pipe in case)", "No external LED needed"],
    ["3V3 / GND", "—", "Power for IMU, DS18B20, INMP441", ""],
], [26 * mm, 28 * mm, 60 * mm, 56 * mm]))
story.append(h2("9.4 Power &amp; battery"))
story.append(power_diagram())
story += bullets([
    "<b>Built-in charging:</b> solder the LiPo to the BAT+/BAT− pads under the XIAO. USB-C plugged in = runs <i>and</i> charges; unplugged = runs from the battery. Red CHG LED on while charging.",
    "<b>Only one 3.7 V LiPo/Li-ion cell</b>, with a protection PCB. Never NiMH. <b>Red = BAT+, black = BAT−</b> — reversing can kill the board.",
    "<b>Charging is slow</b> (low current, ≈ 100 mA per most sources): 500 mAh ≈ 5–6 h — overnight.",
    "<b>Slide switch on the red wire</b> (no switch = always on). Switch must be ON to charge.",
    "<b>Battery %:</b> the XIAO cannot measure it alone — the 2 × 100 kΩ divider to A0 does.",
    "<b>Size:</b> keep the cell ≤ 30 mm wide and ≤ 8 mm thick (503035 or 802535). Avoid 60–100 mAh cells and NiMH packs.",
])
story.append(table([
    ["Estimated runtime", "300 mAh", "500 mAh", "1000 mAh"],
    ["BLE + IMU + temp, no always-on mic", "≈ 10–16 h", "<b>≈ 16–26 h</b>", "≈ 32–50 h"],
    ["Always listening for \"Hey Sentrics\"", "≈ 2–3 h", "<b>≈ 4–5 h</b>", "≈ 7–10 h"],
], [70 * mm, 33 * mm, 33 * mm, 34 * mm]))
story.append(h2("9.5 Enclosure"))
story += bullets([
    "≈ 70 × 35 × 18–22 mm, PETG/ABS. Recessed buttons with a raised rim against accidental presses.",
    "IMU screwed/glued rigidly to the shell. Temperature sensor taped to the LiPo; foam between battery and board.",
    "Mic behind a small hole facing the rider's mouth (chin side), with foam against wind noise.",
    "XIAO antenna stuck flat inside the case, away from the battery. USB-C port reachable. Removable clip + 3M VHB on the helmet.",
])

story.append(brk())
# ---------------- 10
story.append(h1("10. Firmware design (Arduino / PlatformIO, ESP32-S3)"))
story.append(table([
    ["Module", "Responsibility"],
    ["imu_task (100 Hz)", "Read accel/gyro; |a| in g; pitch/roll from gravity (complementary filter); impact &amp; upside-down detection with debounce."],
    ["temp_task (0.2 Hz)", "DS18B20; overheat hysteresis (alarm 60 °C, clear 55 °C)."],
    ["button_task", "Debounce 30 ms; short, long (2 s), double (≤ 400 ms), both-held (10 s)."],
    ["wakeword_task", "I2S 16 kHz from INMP441 → Edge Impulse keyword model \"Hey Sentrics\" → WAKE event. Runs only while a ride is active."],
    ["buzzer / led", "Non-blocking pattern player."],
    ["ble_service", "NimBLE-Arduino GATT server, single bonded phone, notifications, command parser."],
    ["power", "Battery ADC; deep sleep after 10 min disconnected; wake on buttons or IMU motion."],
], [34 * mm, 136 * mm]))
story.append(h2("10.1 BLE GATT service (custom 128-bit UUIDs)"))
story.append(table([
    ["Characteristic", "Props", "Payload"],
    ["imu_event", "Notify", "IMPACT / UPSIDE_DOWN / MOTIONLESS, peak g ×10, tilt °, timestamp"],
    ["orientation", "Notify (5 Hz)", "pitch, roll (0.1°), |a| (0.1 g)"],
    ["temperature", "Notify / Read", "°C ×10, overheat flag"],
    ["battery", "Notify / Read", "percent, charging flag"],
    ["button_event", "Notify", "SOS_LONG, CANCEL, CANCEL_DOUBLE, WAKE (\"Hey Sentrics\"), BOTH_RESET"],
    ["command", "Write", "ALARM_ON(pattern) / ALARM_OFF / SET_THRESHOLDS / RIDE_START / RIDE_STOP / FIND_ME"],
    ["device_info", "Read", "device_id, pairing secret hash, firmware version"],
], [30 * mm, 26 * mm, 114 * mm]))
story.append(h2("10.2 Helmet controls"))
story.append(table([
    ["Action", "Result"],
    ["Hold SOS 2 s", "Start SOS (5 s countdown)"],
    ["Press Cancel", "Cancel countdown / alarm / end call"],
    ["Double-press Cancel  or  say \"Hey Sentrics\"", "Open Sentrics AI"],
    ["Hold both 10 s", "Factory reset (clear phone bond)"],
], [70 * mm, 100 * mm]))
story.append(P("Crash decision is two-stage: the device flags a candidate; the phone confirms with GPS speed history (a helmet dropped while parked is ignored)."))

story.append(brk())
# ---------------- 11
story.append(h1("11. Android app design (React Native + Expo)"))
story.append(h2("11.1 Tech stack"))
story.append(table([
    ["Need", "Package / technology", "Expo Go?"],
    ["Framework", "Expo SDK 58 (expo 58.0.7) + expo-router + TypeScript", "Yes"],
    ["Backend", "@supabase/supabase-js", "Yes"],
    ["Map", "react-native-maps (Google Maps provider)", "Yes"],
    ["Speed &amp; location", "expo-location (speed m/s × 3.6 = km/h)", "Yes"],
    ["Background ride", "Own Kotlin foreground service (RideService) with GPS and headless JS", "APK"],
    ["BLE", "react-native-ble-plx (+ its config plugin)", "APK"],
    ["Auto-SMS + auto-call", "Local Expo module " + mono("sentrics-native") + " (Kotlin)", "APK"],
    ["Contacts", "expo-contacts", "Yes"],
    ["Speech-to-text", "expo-speech-recognition (Android SpeechRecognizer)", "APK"],
    ["Voice replies", "expo-speech", "Yes"],
    ["Alarm sound / notifications", "expo-audio, expo-notifications (full-screen intent)", "Yes / APK"],
    ["Build", "EAS Build (cloud) → APK; " + mono("expo-dev-client") + " for a development build", "—"],
], [36 * mm, 108 * mm, 26 * mm]))
story.append(h2("11.2 Reused from AgriSense (C:\\dev\\AgriSense\\mobile_app)"))
story.append(table([
    ["AgriSense file", "Use in Sentrics"],
    [mono("lib/supabase.ts") + ", " + mono("hooks/useAuth.tsx"), "Supabase client and login — reuse as is"],
    [mono("hooks/useDevices.ts") + " + " + mono("claim_device") + " SQL", "Device ownership — set MAX_DEVICES = 1, drop the \"device online\" gate"],
    [mono("components/") + " Card, StatTile, Badge, ConnectionPill, Button, Field", "Dashboard UI"],
    [mono("theme/tokens.ts"), "Colours and spacing"],
    [mono("lib/connection.ts"), "Replace heartbeat logic with BLE connection state"],
    ["EAS project setup (owner, projectId)", "Same workflow for building the Sentrics APK"],
], [78 * mm, 92 * mm]))
story.append(h2("11.3 Screens"))
story.append(table([
    ["Screen", "Content"],
    ["Sign in", "Email OTP or Google"],
    ["Onboarding", "Permission explanations; SMS restricted-settings guide; battery optimisation + Autostart guide"],
    ["Profile setup", "Rider, blood group, medical notes; bike"],
    ["Emergency contacts", "Up to 5 from phone book; primary; \"send test SMS\""],
    ["Pair device", "BLE scan → bond → claim_device"],
    ["Home", "Speed gauge, map, device status, rider &amp; bike cards, Start/Stop ride, big SOS, Sentrics mic"],
    ["Alert (full screen)", "Countdown, big CANCEL, per-contact SMS status, call status, \"I'm safe\""],
    ["Sentrics AI", "Voice orb, transcript, answers"],
    ["Rides &amp; Alerts", "History, route map, alert log"],
    ["Settings", "Speed limit, crash sensitivity, countdowns, SOS SIM, temperature limit, wake-word on/off, unpair"],
], [36 * mm, 134 * mm]))
story.append(h2("11.4 app.json (Android permissions)"))
story.append(code(
""""android": {
  "package": "com.sentrics.app",
  "permissions": ["SEND_SMS", "CALL_PHONE", "READ_CONTACTS", "READ_PHONE_STATE",
    "ACCESS_FINE_LOCATION", "SYSTEM_ALERT_WINDOW", "BLUETOOTH_SCAN", "BLUETOOTH_CONNECT",
    "RECORD_AUDIO", "POST_NOTIFICATIONS", "USE_FULL_SCREEN_INTENT", "FOREGROUND_SERVICE",
    "FOREGROUND_SERVICE_LOCATION", "FOREGROUND_SERVICE_CONNECTED_DEVICE",
    "REQUEST_IGNORE_BATTERY_OPTIMIZATIONS"]
},
"plugins": ["expo-router", "react-native-ble-plx", "expo-location", "expo-speech-recognition"]"""))

story.append(brk())
# ---------------- 12
story.append(h1("12. Core flows: SOS, crash, overspeed, overheat"))
story.append(KeepTogether([h2("12.1 SOS / emergency state machine"), sos_state_diagram()]))
story.append(h2("12.2 Crash detection"))
story.append(table([
    ["Stage", "Where", "Rule (defaults, configurable)"],
    ["Candidate", "Device", "Peak acceleration &gt; 5 g  OR  tilt &gt; 120° for &gt; 2 s"],
    ["Confirm", "Phone", "Speed &gt; 15 km/h within last 5 s AND now &lt; 5 km/h, OR no motion 10 s after impact"],
    ["Alarm", "Both", "Buzzer + siren + full-screen countdown 15 s; Cancel stops it"],
    ["Alert", "Phone", "Same as SOS: SMS → auto-call → live location 60 min"],
    ["Ignore", "Phone", "Speed below 5 km/h for the last 30 s (helmet dropped while parked)"],
], [22 * mm, 20 * mm, 128 * mm]))
story.append(h2("12.3 Overspeed"))
story += bullets([
    "GPS speed smoothed over 3 samples; limit set by the rider (default 60 km/h).",
    "Above limit 5 s → device beeps 3× and Sentrics says \"You are at 72. Please slow down.\"",
    "Still above after 30 s, or 3 warnings in 10 min → SMS to contacts with speed and map link (max 1 per 10 min).",
])
story.append(h2("12.4 Overheat"))
story.append(P("&gt; 60 °C → chirp + notification \"Device overheating — remove from sun / unplug charger\". &gt; 70 °C → continuous alarm and advice to detach."))

story.append(brk())
# ---------------- 13
story.append(h1("13. Sentrics AI voice assistant & \"Hey Sentrics\" mic"))
story.append(h2("13.1 Pipeline"))
story += bullets([
    "<b>Wake:</b> \"Hey Sentrics\" detected on the helmet (INMP441 + Edge Impulse model on the ESP32S3) → WAKE event over BLE. "
    "Backups: Cancel double-press, or the app mic button.",
    "<b>Listen:</b> the phone records the question through the rider's Bluetooth earphones/headset (or the phone mic) with expo-speech-recognition (English + Hindi).",
    "<b>Understand:</b> a local intent check handles \"call X\", \"SOS\", \"cancel\", \"what's my speed\" offline. Everything else → LLM "
    "(Claude Haiku, " + mono("claude-haiku-5-5") + ") through a Supabase Edge Function with tool definitions.",
    "<b>Act &amp; speak:</b> the app runs the tool and answers with expo-speech.",
])
story.append(callout("Important: call audio",
                     [P("The helmet mic is used for the wake word. During a phone call Android sends audio only to a real Bluetooth headset (HFP), "
                        "not over our BLE link. So the rider talks to the caller through <b>Bluetooth earphones or a helmet headset/intercom</b>.")],
                     bg=LAMBER, edge=colors.HexColor("#8A6D00")))
story.append(h2("13.2 Wake-word plan (Edge Impulse)"))
story += bullets([
    "Record \"Hey Sentrics\" 50–100 times (different voices, with helmet on, some with wind/traffic noise) plus background noise samples.",
    "Train a keyword-spotting model in Edge Impulse (free), export as an Arduino library, run it on the XIAO ESP32S3 (8 MB PSRAM).",
    "Runs only while a ride is active to save battery; if accuracy is poor, Cancel double-press remains the reliable way to open the AI.",
])
story.append(h2("13.3 AI tools"))
story.append(table([
    ["Tool", "What it does"],
    ["call_contact(name)", "Fuzzy-search contacts, confirm if 2+ matches, dial automatically"],
    ["send_location(name)", "SMS the current location to a contact"],
    ["start_navigation(place)", "Open Google Maps navigation (free intent)"],
    ["get_speed() / get_device_status()", "Speed, device battery, temperature, connection"],
    ["trigger_sos() / cancel_alert()", "Start or cancel the SOS flow"],
    ["read_last_alert()", "Read the last alert and its status"],
], [52 * mm, 118 * mm]))
story.append(h2("13.4 \"Sentrics, call Ankul\""))
story += bullets([
    "Speech-to-text returns several alternatives; each is matched to contact names (normalised fuzzy + phonetic match, Hindi transliteration).",
    "1 strong match → \"Calling Ankul\" → dial after 2 s (Cancel aborts). 2+ matches → \"Ankul Tiwari or Ankul Sharma?\". None → \"I couldn't find Ankul.\"",
])

story.append(brk())
# ---------------- 14
story.append(h1("14. Supabase backend (reusing AgriSense)"))
story.append(table([
    ["Table / function", "Key columns / purpose"],
    ["profiles", "id (= auth uid), name, phone, blood_group, medical_notes, photo_url, speed_limit"],
    ["bikes", "id, owner_id, make_model, reg_number, colour"],
    ["emergency_contacts", "id, owner_id, name, phone, is_primary, sort_order"],
    ["device_registry", "device_id, pairing_secret (seeded per device, like AgriSense)"],
    ["devices", "device_id (UNIQUE), owner_id, firmware, last_seen, battery"],
    ["claim_device(device_id, secret)", "Reused from AgriSense: one owner per device; codes UNKNOWN_DEVICE / ALREADY_YOURS / CLAIMED_BY_OTHER; limit 1 per account"],
    ["rides", "id, owner_id, started_at, ended_at, distance_km, max_speed, avg_speed, route"],
    ["alerts", "id, owner_id, type (SOS/CRASH/OVERSPEED/OVERHEAT), lat, lng, speed, status, sms_report, created_at"],
    ["live_locations", "share_token, owner_id, lat, lng, speed, updated_at, expires_at"],
], [48 * mm, 122 * mm]))
story += bullets([
    "<b>RLS</b>: users only see rows where owner_id = auth.uid().",
    "<b>Live tracking</b>: static page (Vercel/Netlify/GitHub Pages) reads one live_locations row by token + Realtime.",
    "<b>Edge Function \"sentrics-ai\"</b>: holds the LLM key, returns tool calls/replies.",
    "<b>Free tier</b>: projects pause after 7 days of inactivity — open the dashboard before demos. SOS never depends on Supabase.",
])

story.append(brk())
# ---------------- 15
story.append(h1("15. Cost: free vs paid"))
story.append(table([
    ["Item", "Cost", "Notes"],
    ["Device hardware", "≈ ₹1,700–2,500", "One prototype"],
    ["SOS / alert SMS", "Free on unlimited plans, else normal rate", "Rider's SIM, no internet"],
    ["Auto call", "Normal call rate", "Rider's SIM"],
    ["Google Maps SDK for Android", "Free", "Google Cloud billing account (card) required"],
    ["Speed, location, navigation", "Free", "Phone GPS; Google Maps app for navigation"],
    ["Supabase", "Free tier", "500 MB DB, Realtime, Edge Functions"],
    ["Expo / EAS Build", "Free tier", "Limited cloud builds per month; enough for the project"],
    ["Edge Impulse", "Free (developer)", "Wake-word training"],
    ["Claude API", "Pay per use", "Haiku: a few rupees per day of testing"],
    ["Play Store account", "US$25 one-time (optional)", "Needs SMS permission declaration"],
    ["Automatic WhatsApp", "Not possible free", "Only a one-tap pre-filled share"],
], [48 * mm, 52 * mm, 70 * mm]))

# ---------------- 16
story.append(h1("16. Tools that make the build easier"))
story.append(table([
    ["Tool", "Use", "Cost"],
    ["nRF Connect (Android app)", "See the ESP32's BLE data and button presses before writing app code", "Free"],
    ["Wokwi (online simulator)", "Test ESP32 + MPU6050 + DS18B20 + buttons logic in the browser before parts arrive", "Free"],
    ["Edge Impulse", "Train and export the \"Hey Sentrics\" model for the ESP32S3", "Free"],
    ["Expo Go", "Fast UI development without builds", "Free"],
    ["EAS Build", "Build the APK in the cloud — no Android Studio/JDK on the PC", "Free tier"],
    ["Arduino IDE / PlatformIO", "Write and flash the firmware (NimBLE-Arduino, Adafruit MPU6050, DallasTemperature)", "Free"],
    ["Supabase dashboard", "Tables, RLS, Edge Functions, logs", "Free tier"],
    ["Serial monitor", "Debug crash thresholds with live IMU numbers", "Free"],
], [44 * mm, 106 * mm, 20 * mm]))

story.append(brk())
# ---------------- 17
story.append(h1("17. Implementation plan"))
story.append(P("≈ 12 weeks for a team of 2–4. The two new and risky parts (automatic SMS and Bluetooth) are proven first."))
story.append(table([
    ["Phase", "Weeks", "Work", "Exit criteria"],
    ["P0 — SMS + BLE spike", "1", "Expo app with Kotlin sentrics-native module + foreground service; EAS APK; ESP32 SOS button over BLE (test with nRF Connect)", "SMS delivered in all 5 conditions on 3 phones; helmet button triggers it"],
    ["P1 — Hardware + firmware", "2–3", "XIAO + IMU + DS18B20 + buttons + buzzer + mic on breadboard (Wokwi first); firmware modules; GATT; bonding", "All characteristics in nRF Connect; impact detected"],
    ["P2 — App foundation", "4–5", "Expo project, AgriSense auth/Supabase/UI reuse, schema + RLS + claim_device, onboarding &amp; permissions, profile, bike, contacts, pairing", "Sign in, add contacts, pair; 2nd phone rejected"],
    ["P3 — Dashboard &amp; maps", "6", "Ride foreground service, speed gauge, map, device status, ride recording", "Live data with screen off 30 min"],
    ["P4 — Safety engine", "7–8", "SOS, crash fusion, overspeed, overheat, auto-call, SMS status/retry, live-tracking page, alert log", "Helmet SOS → SMS + call ≤ 10 s; drop tests pass"],
    ["P5 — Sentrics AI + wake word", "9–10", "Speech, local intents, Edge Function + LLM tools, call-by-name; Edge Impulse \"Hey Sentrics\"", "\"call Ankul\" ≥ 9/10; wake word ≥ 8/10"],
    ["P6 — Enclosure &amp; field test", "11–12", "3D-printed case, mount, battery test, ride tests, threshold tuning, report &amp; demo video", "Battery targets met; ≤ 1 false alarm / 5 h"],
], [32 * mm, 13 * mm, 72 * mm, 53 * mm]))
story.append(h2("17.1 Repository layout"))
story.append(code("D:\\Helmet\\\n  firmware/      PlatformIO / Arduino (imu, temp, buttons, buzzer, wakeword, ble, power)\n  app/           Expo app (app/ screens, lib/, hooks/, components/ from AgriSense)\n    modules/sentrics-native/   Kotlin: sendSms, call\n  supabase/      migrations/*.sql (incl. claim_device), functions/sentrics-ai/\n  web-tracker/   live-tracking page\n  hardware/      wiring, BOM, enclosure STL\n  docs/          this PRD"))

story.append(brk())
# ---------------- 18
story.append(h1("18. Test plan"))
story.append(table([
    ["ID", "Test", "Expected result"],
    ["T-01", "SOS from helmet, app open", "Countdown → SMS to all → call primary"],
    ["T-02", "SOS, screen locked 10 min, app in background", "Same as T-01 within 10 s"],
    ["T-03", "SOS with mobile data OFF", "SMS + call work; live link uploads later"],
    ["T-04", "SOS then Cancel within countdown", "No SMS; logged as cancelled"],
    ["T-05", "Dual-SIM, SOS SIM = SIM 2", "SMS from SIM 2"],
    ["T-06", "No signal / no balance", "Failed status, retries, succeeds later"],
    ["T-07", "Helmet dropped while parked", "No emergency alert"],
    ["T-08", "Simulated crash (IMU replay + speed), then real drop while moving on a trolley", "15 s alarm → alert"],
    ["T-09", "Speed above limit 40 s", "Beep + voice, then 1 SMS"],
    ["T-10", "Second phone tries to pair / claim", "Rejected by device and Supabase"],
    ["T-11", "Heat &gt; 60 °C (hair dryer)", "Overheat chirp + notification"],
    ["T-12", "\"Sentrics, call Ankul\" ×10 (quiet and noisy)", "≥ 9 correct calls"],
    ["T-13", "\"Hey Sentrics\" ×10 with helmet on", "≥ 8 detections; few false wakes"],
    ["T-14", "Xiaomi/Samsung, battery saver on, 1 h ride", "Service alive after onboarding settings"],
    ["T-15", "Device battery 100% → cut-off (wake word on / off)", "≥ 4 h / ≥ 16 h"],
], [14 * mm, 86 * mm, 70 * mm]))

story.append(brk())
# ---------------- 19
story.append(h1("19. Honest confidence check, risks & mitigations"))
story.append(table([
    ["Part", "Confidence", "Why"],
    ["ESP32 + buttons + IMU + temperature", "Very high", "Very common parts, many tutorials"],
    ["ESP32 BLE → phone", "Very high", "Same principle as fitness bands"],
    ["App, speed, maps, Supabase", "Very high", "Already built in AgriSense"],
    ["Automatic SMS from the rider's SIM", "High", "Official Android API; Play policy names emergency alerts"],
    ["\"Call Ankul\" → real call", "High", "Official ACTION_CALL"],
    ["AI assistant", "High", "Speech → LLM → action is standard"],
    ["\"Hey Sentrics\" on the helmet in wind", "Medium", "Needs good training data; button backup exists"],
], [62 * mm, 26 * mm, 82 * mm]))
story.append(Spacer(1, 6))
story.append(table([
    ["Risk", "Likelihood", "Mitigation"],
    ["SMS permission blocked on side-loaded APK", "High", "Guided restricted-settings onboarding; verified in P0"],
    ["Play Store rejects SEND_SMS", "Medium", "Emergency-alert exception; else distribute the APK"],
    ["OEM kills background service", "High", "Battery/Autostart guide, foreground service, watchdog"],
    ["False crash alarms", "Medium", "Two-stage detection with speed; 15 s cancel; tuning"],
    ["Wake word unreliable / drains battery", "Medium", "Ride-only listening; Cancel double-press backup"],
    ["Phone dead / no network", "Low–Med", "Device keeps beeping; v2 SIM module"],
    ["BLE drops in pocket", "Medium", "Auto-reconnect, link-loss warning, external antenna"],
    ["Expo Go crashes on native modules", "Medium", "IS_EXPO_GO guard + fake device"],
    ["Supabase free project paused", "Medium", "Open before demos; SOS independent of Supabase"],
], [62 * mm, 22 * mm, 86 * mm]))

# ---------------- 20
story.append(h1("20. Future roadmap (v2)"))
story += bullets([
    "Crash photo: would need a camera (e.g. switching to the XIAO ESP32S3 Sense, not used in v1) to capture a photo on crash, upload it to Supabase and add the link to the follow-up SMS.",
    "Optional 4G module (e.g. A7670) for phone-independent SOS.",
    "Helmet-worn detection; ride score; \"Reached home safely\" auto-SMS; OTA firmware updates; iOS companion (push only).",
])

story.append(brk())
story.append(h1("Appendix: research sources"))
src = [
    ("Android Developers — SmsManager", "http://developer.android.com/reference/android/telephony/SmsManager.html"),
    ("Android Developers — Manifest.permission (SEND_SMS)", "https://developer.android.com/reference/android/Manifest.permission"),
    ("Google Play — Use of SMS or Call Log permission groups", "https://support.google.com/googleplay/android-developer/answer/10208820?hl=en"),
    ("Android Help — Restricted settings", "https://support.google.com/android/answer/12623953?hl=en"),
    ("Android Authority — Android 15 restricted settings", "https://androidauthority.com/android-15-restricted-settings-sideloading-3481098"),
    ("9to5Google — Android 15 sideloading restrictions", "https://9to5google.com/2024/09/12/android-15-sideloaded-apps-restrictions/"),
    ("textbee.dev — SMS permission on Android 15/16", "https://textbee.dev/blog/android-15-send-sms-permission-guide"),
    ("Android Developers — Foreground service types", "https://developer.android.com/develop/background-work/services/fgs/service-types"),
    ("Expo — SMS (expo-sms opens the composer)", "https://docs.expo.dev/versions/latest/sdk/sms.md"),
    ("Expo blog — BLE apps with Expo (not in Expo Go)", "https://expo.dev/blog/how-to-build-a-bluetooth-low-energy-powered-expo-app"),
    ("CheapestInIndia — XIAO ESP32S3 price history", "https://www.cheapestinindia.com/price-history/seeed-studio-xiao-esp32s3-sense-24ghz-wi-fi-ble-50-ov2640-camera-sensor-digital-microphone-8mb-flash-8mb-psram-rich-interface-battery-charging-supported-iot-embedded-ml--66abfd983cd01a5a2063e095"),
    ("Core Electronics — XIAO ESP32S3 specs", "https://core-electronics.com.au/seeed-studio-xiao-esp32s3.html.plain.md"),
    ("Hubtronics — ESP32-S3 SuperMini", "https://hubtronics.in/development-boards/esp32-s3-supermini-board"),
    ("Indian Hobby Center — ESP32-S3 N16R8 dual Type-C", "https://www.indianhobbycenter.com/products/esp32-s3-n16r8-development-board-with-wifi-bluetooth-5-0-dual-type-c"),
    ("Robocraze — Waveshare ESP32-S3-Zero", "https://robocraze.com/products/waveshare-esp32-s3-zero-development-board-240mhz"),
]
for name, url in src:
    story.append(Paragraph("• %s<br/><font color='#1E6FD9' size='7.6'><link href='%s'>%s</link></font>" % (name, url, url.replace("&", "&amp;")), S["small"]))
    story.append(Spacer(1, 2.5))

# ---------- build ----------
doc = BaseDocTemplate(OUT, pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm, topMargin=20 * mm, bottomMargin=20 * mm,
                      title="Sentrics — PRD & Implementation Plan v" + VERSION, author="Sentrics project team", subject="Smart helmet safety device")
frame = Frame(20 * mm, 18 * mm, A4[0] - 40 * mm, A4[1] - 38 * mm, id="f")
doc.addPageTemplates([PageTemplate(id="cover", frames=[frame], onPage=on_cover),
                      PageTemplate(id="main", frames=[frame], onPage=on_page)])
doc.build(story)
print("Wrote", OUT)
