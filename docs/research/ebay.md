# eBay — Research Findings

**Verdict:** Easiest and most robust. Official, legal API. Requires free developer credentials.

## Access method

**eBay Browse API** `item_summary/search`:

```
GET https://api.ebay.com/buy/browse/v1/item_summary/search
Headers:
  Authorization: Bearer <APPLICATION_ACCESS_TOKEN>
  X-EBAY-C-MARKETPLACE-ID: EBAY_US
```

Auth is an **application access token** via the OAuth **client-credentials** grant (no user login). Scope: `https://api.ebay.com/oauth/api_scope`. Token lasts 2h — cache it.

```
POST https://api.ebay.com/identity/v1/oauth2/token
  Authorization: Basic base64(ClientId:ClientSecret)
  Content-Type: application/x-www-form-urlencoded
  grant_type=client_credentials&scope=https://api.ebay.com/oauth/api_scope
```

## Query for our car

- `q=Audi TT quattro Roadster`
- `category_ids=6001` (eBay Motors › Cars & Trucks)
- `filter=buyingOptions:{FIXED_PRICE|AUCTION},itemLocationCountry:US` — **must include AUCTION**, most vehicles are auction/classified format.
- Rate limit: 5,000 calls/day per keyset.

## Gotcha: vehicle attributes not in search summary

Year / transmission / body style are **not** in `item_summary/search`. They require a separate `getItem` call (`localizedAspects[]`). We instead parse them from the **title**, which reliably contains "2005", "3.2", "Roadster", "Automatic" for these cars. `price.value` is a **string**; auctions carry `currentBidPrice`.

## Fields → normalized (`itemSummaries[]`)

`legacyItemId`→sourceId · `itemWebUrl`→url · `title`→title (+parse year/body/engine/trans) · `price.value`/`currentBidPrice.value`→price · `image.imageUrl`→image · `itemLocation.city,stateOrProvince`→location.

## Setup required from user

Create a free eBay developer account, generate a Production keyset (App ID + Cert ID), and set `EBAY_CLIENT_ID` + `EBAY_CLIENT_SECRET` (or a pre-minted `EBAY_TOKEN`). Implemented in `src/scrapers/ebay/ebay.ts`.
