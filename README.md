# Yadegar-e Imam Stadium — Interactive 3D Seat Selection Demo

**AmirixCode | Amirreza Seyed Rahmani (امیررضا سید رحمانی)**

[**Launch the live demo / اجرای دموی آنلاین**](https://amirixcode.github.io/yadegar-imam-demo/) · [English](#english) · [فارسی](#فارسی) · [Developer profile](https://github.com/amirixcode)

> Independent, unofficial front-end portfolio project. This is a technical prototype, not an official ticketing platform.

## English

### Project overview

Yadegar-e Imam is an interactive stadium visualization and seat-selection experience inspired by the football stadium in Tabriz, Iran. Its purpose is to demonstrate how a digital ticketing journey can help visitors understand a stadium's layout, select a seat and preview its approximate view before confirming a simulated reservation.

### Key features

- Interactive three-dimensional stadium with orbit and top-down views, zoom and reset controls.
- Visual section selection and sample lower-tier inventory: 16 blocks, 24 rows and 24 seats per block (9,216 illustrative seats; not the stadium's real capacity).
- Available, reserved and selected seat states; live sample availability count and price preview.
- Seat-level pitch view, nearby-seat exploration and simulated reservation confirmation.
- Persian right-to-left interface, bundled Persian fonts, responsive layout and pointer/touch-friendly interactions.
- Static hosting with no account, package installation, database or payment processing required.

### Technology stack & engineering approach

| Technology | Responsibility |
| --- | --- |
| HTML5 | Semantic document structure, accessible controls, canvas and confirmation dialog |
| CSS3 | Responsive layout, RTL interface, design tokens, states and local typography |
| Vanilla JavaScript (ES6+) | Application state, DOM events, seat selection, simulated pricing and validation |
| WebGL and GLSL | Browser-based 3D rendering with custom geometry, camera mathematics and shaders |
| Canvas | Stadium rendering surface and fallback rendering approach |
| Browser sessionStorage | Keeps simulated reservations within the current browser session |
| Git & GitHub | Versioned development and a separate public demonstration repository |
| GitHub Pages | HTTPS static deployment of the public demo |

### Architecture

The development implementation separates seat inventory, visualization and application interactions. The published demo combines those JavaScript modules into a single distribution bundle (demo.js). Rendering uses programmatically generated stadium and seating geometry, vector and camera calculations, depth-tested color-ID seat picking, and higher-resolution geometry for the selected sector to reduce unnecessary rendering work. The UI uses a single selection state to keep the stadium view, seat list, price preview and reservation workflow in sync.

| Published asset | Purpose |
| --- | --- |
| index.html | Interface and document structure |
| style.css | Layout, responsive styling and visual states |
| demo.js | Combined seat data, rendering engine and interaction logic |
| persian.ttf / persian-bold.ttf | Bundled local fonts |
| font-license.txt | Third-party typeface license |
| .nojekyll | Static GitHub Pages publication configuration |

### How to explore

1. Open the live demo in a modern mobile or desktop browser.
2. Rotate the stadium or switch to its top-down view.
3. Choose a lower-tier section, row and available seat.
4. Open the seat-view preview and explore nearby seats.
5. Confirm the sample reservation; no payment or real booking is performed.

The production-facing demo is deployed from the root of the main branch of this repository. No build command is required. The main development repository and its commit history remain private; the browser-delivered demo assets are public.

### Scope & limitations

The stadium dimensions, individual seat positions, availability and sample prices are illustrative. This prototype does not connect to a real ticket inventory, backend, authentication service or payment gateway. No personal data is requested by the demo. Availability is simulated locally, not synchronized across different visitors. Hardware and browser support may affect 3D performance.

## فارسی

### معرفی پروژه

پروژه یادگار امام، یک نمونه‌کار فرانت‌اند و تجربه تعاملی انتخاب صندلی با الهام از ورزشگاه یادگار امام تبریز است. هدف آن شبیه‌سازی مسیر خرید بلیت و نمایش تقریبی زاویه دید از صندلی پیش از رزرو آزمایشی است. این پروژه سامانه رسمی فروش بلیت نیست.

### امکانات اصلی

- مدل سه‌بعدی تعاملی ورزشگاه، نمای بالا، چرخش، بزرگ‌نمایی و بازنشانی دوربین.
- انتخاب بلوک، ردیف و صندلی؛ شامل ۱۶ بلوک، ۲۴ ردیف و ۲۴ صندلی در هر بلوک (۹٬۲۱۶ صندلی نمونه، نه ظرفیت واقعی ورزشگاه).
- نمایش وضعیت آزاد، رزروشده و منتخب، شمارش موجودی نمونه و قیمت تقریبی.
- مشاهده زاویه دید از صندلی، بررسی صندلی‌های مجاور و تأیید رزرو آزمایشی.
- طراحی واکنش‌گرا، رابط راست‌به‌چپ و فونت فارسی محلی؛ قابل استفاده در مرورگرهای مدرن.

### فناوری‌ها و معماری

| فناوری | کاربرد |
| --- | --- |
| HTML5 | ساختار معنایی صفحه، کنترل‌ها، Canvas و پنجره تأیید |
| CSS3 | طراحی رابط، واکنش‌گرایی، راست‌چین‌سازی و نمایش وضعیت‌ها |
| JavaScript (ES6+) | مدیریت وضعیت، رویدادها، انتخاب صندلی، قیمت‌گذاری نمایشی و اعتبارسنجی |
| WebGL / GLSL | رندر سه‌بعدی، هندسه تولیدشده با کد، شیدر و محاسبات دوربین |
| Canvas | سطح رندر و مسیر جایگزین برای نمایش |
| sessionStorage | نگهداری رزروهای آزمایشی در نشست همان مرورگر |
| Git / GitHub | کنترل نسخه و تفکیک مخزن توسعه از نسخه نمایشی |
| GitHub Pages | انتشار رایگان نسخه استاتیک بر بستر HTTPS |

در معماری توسعه، داده‌های صندلی، موتور بصری و منطق تعامل از هم جدا هستند؛ در نسخه انتشار این بخش‌ها در فایل demo.js تجمیع شده‌اند. برای انتخاب صندلی در مدل، از روش شناسایی رنگی با بررسی عمق و برای کنترل جزئیات رندر، از هندسه دقیق‌تر در بلوک منتخب استفاده شده است. این نسخه بدون نیاز به نصب برنامه، دیتابیس، سرور اختصاصی یا درگاه پرداخت اجرا می‌شود.

### راهنمای تست

۱. وارد لینک دموی آنلاین شوید. ۲. ورزشگاه را بچرخانید یا نمای بالا را انتخاب کنید. ۳. یک بلوک، ردیف و صندلی آزاد انتخاب کنید. ۴. زاویه دید را بررسی کنید. ۵. رزرو آزمایشی را تأیید کنید.

مدل معماری، صندلی‌ها، قیمت‌ها و ظرفیت نمایشی تقریبی و صرفاً آزمایشی هستند. رزرو و پرداخت واقعی انجام نمی‌شود، اطلاعات شخصی دریافت نمی‌شود و موجودی بین مرورگرهای مختلف مشترک نیست. کیفیت اجرای سه‌بعدی به دستگاه و مرورگر وابسته است. مخزن و تاریخچه توسعه خصوصی باقی می‌مانند؛ فایل‌های ضروری نمایش آنلاین عمومی‌اند.

## Developer | طراح و توسعه‌دهنده

**Amirreza Seyed Rahmani — امیررضا سید رحمانی**

**Brand:** AmirixCode  
**Portfolio:** [amirixcode.ir](https://amirixcode.ir/)  
**GitHub:** [@amirixcode](https://github.com/amirixcode)

Please use this repository's live demo link to explore the project. This public repository is a distribution for demonstration purposes, not a declaration of open-source licensing.
