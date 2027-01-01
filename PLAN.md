# Implementation plan

Complete these gates in order. Test and push each milestone. Keep sample and live results separate.

1. Establish this plan and README on main. Treat insta as Swiggy Instamart. Checkout and payment stay with the merchant.
2. Build a shared comparison engine and sample catalog for Instamart, Blinkit, BigBasket, Zepto, Swiggy Food, Zomato, EatSure and Toing. Verify pack rounding, unit prices, budgets, rating filters and alternatives.
3. Add a stdio MCP server, official Swiggy search adapter and configurable partner feeds. Verify protocol calls and mapping with fixtures. Expose provider coverage, unavailable prices and checkout destination honestly.
4. Connect signed WhatsApp webhooks to the same engine. Verify challenge, signatures, replies, selection and duplicate handling offline.
5. Ship local demo, configuration, integration guide and end-to-end checks. Verify clean Git state and remote.
6. Production gate requires approved provider access, live location and price checks, merchant checkout links, Meta credentials and public HTTPS. Validate with consenting test users before enabling real transactions. Never collect payment details or place an order silently.
