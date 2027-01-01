# Implementation plan

Complete these gates in order. Test and push each milestone. Keep sample and live results separate.

1. Establish this plan and README on main. Treat insta as Swiggy Instamart. Checkout and payment stay with the merchant.
2. Build a shared comparison engine and sample catalog for Instamart, Blinkit, BigBasket, Zepto, Swiggy Food, Zomato, EatSure and Toing. Verify pack rounding, unit prices, budgets, rating filters and alternatives.
3. Add a stdio MCP server, official Swiggy search adapter and configurable partner feeds. Verify protocol calls and mapping with fixtures. Expose provider coverage, unavailable prices and checkout destination honestly.
4. Connect signed WhatsApp webhooks to the same engine. Verify challenge, signatures, replies, selection and duplicate handling offline.
5. Ship local demo, configuration, integration guide and end-to-end checks. Verify clean Git state and remote.
6. Production gate requires approved provider access, live location and price checks, merchant checkout links, Meta credentials and public HTTPS. Validate with consenting test users before enabling real transactions. Never collect payment details or place an order silently.

## Basket milestone sequence

The customer now wants checkout inside WhatsApp. Keep the existing release gate for actual payment and fulfillment.
1. Support lists, quantities in grams, millilitres and pieces, whole-basket budgets, complete single and split orders, fees, minimums, coupons and delivery estimates. Test missing stock and grouping by restaurant.
2. Wire comparisons and review into MCP and WhatsApp. Add reply buttons, edits, separate customer sessions and explicit simulated checkout. Keep live purchases disabled until a verified merchant payment integration is available.
3. Provide a local browser preview of the chat with no keys or customer installation. Test end to end and document deployment limits.
Basket milestones 1–3 verified locally. Live merchant quotes, customer authorization, fulfillment, payment confirmation and public WhatsApp deployment remain pending.
