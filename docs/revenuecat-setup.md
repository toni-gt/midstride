# RevenueCat setup (to finish once the store apps are connected)

## Cancellation save offer (Customer Center → Retention → Cancellation Retention Discount)

- Title: **Wait, you've come so far!**
- Subtitle: **Let's keep going together. Here's 30 more days free to keep building the strength you've been working for.**
- Eligibility: First seen **more than 0 days** (the default 14 days would hide it from members still in the 14-day trial).
- Associated offers:
  - Google Play, monthly plan: offer "30 days free, then 15% off for 1 month", tagged `rc-customer-center`.
  - App Store, monthly plan: promotional offer "Free, 1 month" (Apple allows one discount type per offer).

RevenueCat only saves this screen once a real store product and offer are attached.

## Refunds

Allbody Plus payments are non-refundable (Terms of Use, section 4). In Customer Center → Settings, turn off
the "Request a refund" path so the cancel flow doesn't offer one. Apple and Google can still refund a member
under their own policies; RevenueCat's webhook then ends her access automatically.
