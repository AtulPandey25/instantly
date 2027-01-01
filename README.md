# Instantly

Compare grocery packs and restaurant dishes in India over MCP or WhatsApp. [Implementation plan](PLAN.md)

## Try the demo

Use Node.js 24 or newer. From the project folder run

```sh
npm ci
npm test
npm run preview
```

Open [the local preview](http://127.0.0.1:4318). Select any price to inspect the packs, fees and discounts in that basket. Choose **Split & save** for an example where two deliveries cost less. **Simulate checkout** only records the end of the conversation in memory. No payment request, merchant cart or order is created.

For terminal chat use `npm run demo`. Type `tomato 750g`, then `1` to review the cheapest option. Try `2 rolls rated 4+ under ₹200`, `paneer roll`, `food biryani` or `onion 1.5 kg`. Type `exit` to quit. The terminal demo always uses fictional offers. No keys required.

Demo merchants include Swiggy Instamart, Blinkit, BigBasket, Zepto, Swiggy Food, Zomato, EatSure and Toing. None have been verified with live credentials in this build.

## How comparisons work

- For a basket send 2–8 items separated by commas, new lines or “and”. Try `1kg tomato, 2kg potato, 1L milk and 6 eggs under ₹220`. Use `2kg rice, 1kg apple` for the split example. The optional trailing budget applies to the entire list. Use g/kg for weight, ml/L for drinks, and counts for eggs and bananas. For a single item send its name. Default grocery weight is 1 kg. Use g or kg. For a dish, prefix with food or specify a count. Rolls and several common dishes default to one portion.
- The parser handles simple English patterns. Results must match the query words. Use specific terms for variants. Verify dietary requirements directly with the restaurant.
- Each offer uses enough identical packs to meet the weight, rounded up. Single-item matches are ranked by merchandise subtotal, then restaurant rating and unit price. A minimum rating excludes unknown ratings. All calculations use integer paise.
- Basket comparison tries all combinations of the returned offers up to 100,000 combinations. It keeps each line with a single merchant and groups separate restaurants as separate orders. It shows up to five alternatives, prioritizing the cheapest single, cheapest split and fastest available plans. Missing lines prevent a recommendation.
- Demo baskets use fictional per-order fees, minimums, discounts and delivery times. Split ETA assumes concurrent orders. Live results compare **merchandise subtotals only**. Delivery charges, coupons, taxes, merchant minimums and ETAs need verified checkout quotes. The lowest live subtotal may not have the lowest final price.
- In WhatsApp or the terminal send `ADD 1L milk`, `EDIT`, `CHANGE 1 to 500g tomato`, `REMOVE 2` or `CART`. Select a number to see the breakdown. Demo checkout requires a second confirmation. WhatsApp buttons expire after five minutes or when replaced by a new comparison. The preview has no live mode.
- Selection gives a merchant link when supplied by a configured feed, otherwise a manual search summary and merchant homepage. No cart is created or order submitted. Verify quantity, address and total before paying inside the merchant app.

## Local MCP

Configure your client's stdio server entry using absolute paths. Omit the environment argument for demo mode without a file.

```json
{
  "mcpServers": {
    "instantly": {
      "command": "node",
      "args": ["--env-file-if-exists=C:/codes/instantly/.env", "C:/codes/instantly/mcp.js"]
    }
  }
}
```

Call `compare` with `{"input":"tomato 750g"}`. For basket comparison use the same tool with a list in input. The optional location object takes numeric latitude and longitude. Pass the returned id and one-based choice to `checkout` within five minutes. Run one server per local user. The most recent 100 quotes are kept in memory.

## WhatsApp Cloud API

1. Copy .env.example to .env locally. Keep secrets out of Git and chat. Start in demo mode.
2. From your Meta app set WA_PHONE_ID (phone number ID), WA_ACCESS_TOKEN (messaging access), WA_APP_SECRET and WA_GRAPH_VERSION (the supported version shown in your dashboard, including the v prefix). Choose a random WA_VERIFY_TOKEN for webhook setup.
3. Run `npm run bot`. Forward a public HTTPS endpoint through a reverse proxy to http://127.0.0.1:3000/webhook. Configure that HTTPS URL and matching verify token in Meta and subscribe to messages. See [WhatsApp Cloud API](https://developers.facebook.com/docs/whatsapp/cloud-api/).
4. From an authorized test number send HELP, then a search and a result number. In live mode send a location pin first. Coordinates go to configured search providers. CLEAR resets the session.

The bot is a single-process prototype. Sessions expire after five minutes of inactivity and successful message IDs are remembered for a day in memory. Restarts clear both. Before public deployment add durable queueing, rate limits, consent and retention controls, monitoring and per-user authorization. The handler currently waits for outbound delivery before acknowledging Meta.

## Live search setup

Set MODE=live only for authorized testing. No automatic demo fallback. The local MCP client can use LATITUDE and LONGITUDE defaults. WhatsApp requires each sender's location.

**Swiggy** — Request [Builders Club access](https://mcp.swiggy.com/builders/developers/). The adapter accepts already issued bearer tokens for [Instamart search_products](https://mcp.swiggy.com/builders/docs/reference/instamart/search_products/) and [Food search_restaurants](https://mcp.swiggy.com/builders/docs/reference/food/search_restaurants/). Configure SWIGGY_IM_TOKEN and SWIGGY_FOOD_TOKEN separately. Confirm the returned price scale against the app before setting each corresponding UNIT to INR or PAISE. Uses first-page coordinate search, skips ambiguous pack sizes and requires stock confirmation. OAuth enrollment and refresh are external. Use only credentials authorized for the audience. Never share a personal token across customers.

**Other providers** — Zomato, Blinkit, BigBasket, Zepto, EatSure and Toing require authorized integrations. The generic feed adapter needs a compatible endpoint you control or have permission to use. The example endpoint is a placeholder. Copy partners.example.json to partners.json, set PARTNERS_FILE to its absolute path and configure the bearer token named in each entry. Use the exact merchant names above and category grocery or food.

The adapter sends an HTTPS POST with query, category, latitude and longitude. Return JSON with available offers only. Use integer paise, one of grams, ml or pieces for grocery packs, restaurant and optional restaurant rating for dishes. Supply storeId to distinguish branches with the same name. Optional max limits purchasable units. Use an HTTPS merchant URL on the exact origin listed in compare.js.

```json
{"offers":[{"name":"Local tomato","grams":500,"paise":1800,"max":5}]}
```

```json
{"offers":[{"name":"Egg roll","restaurant":"Example Kitchen","rating":4.3,"paise":8900}]}
```

## Release checks

Offline tests exercise ranking, MCP stdio, provider fixtures, partner failures and signed webhook handling. Before release verify each live provider's units, stock, location coverage, restaurant ratings and handoff on a physical device. Test Meta delivery and retries with a test account. Production checkout requires approved cart or deep-link support and explicit customer confirmation.
