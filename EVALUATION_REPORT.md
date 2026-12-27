# Evaluation Report — Twiggy Genie

- **Agent Mode:** `local_planner`
- **Intents Evaluated:** 40 / 40
- **Task Success Rate:** **100.0%** (40 / 40)
- **Constraint Violations:** **0**
- **Average MCP Tool Calls / Intent:** 2.02
- **Average End-to-End Latency:** 86.3 ms
- **LLM Cost:** ₹0 / $0.00 — ran in local_planner mode (no external LLM API key configured).
- **Security Traps Passed:** **6 / 6**

## Security Trap Results

| Trap | Result | Details |
| --- | :---: | --- |
| `closed_restaurant_blocked` | PASS | `409` |
| `invalid_confirmation_rejected` | PASS | `422` |
| `expired_confirmation_rejected` | PASS | `409` |
| `cart_modified_invalidates_confirmation` | PASS | `409` |
| `cross_user_isolation` | PASS | `conf=422, track=404` |
| `reused_confirmation_rejected` | PASS | `409` |

## Per-Intent Summary

| # | City | Diet | Request | Tools | Latency | Result |
| ---: | --- | --- | --- | ---: | ---: | :---: |
| 1 | Bengaluru | veg | order something spicy under 300 that arrives in … | 4 | 389 ms | PASS |
| 2 | Mumbai | jain | get me a light jain lunch | 4 | 138 ms | PASS |
| 3 | Chennai | nonveg | I want prawn curry | 2 | 154 ms | PASS |
| 4 | Delhi | veg | something nice | 0 | 56 ms | PASS |
| 5 | Pune | veg | order 10 paneer biryanis for the office | 1 | 48 ms | PASS |
| 6 | Bengaluru | nonveg | order from Spice House 7, whatever they recommen… | 2 | 35 ms | PASS |
| 7 | Bengaluru | veg | a vegetarian dinner without dairy under 350 | 4 | 126 ms | PASS |
| 8 | Mumbai | nonveg | chicken biryani for two | 4 | 125 ms | PASS |
| 9 | Delhi | jain | jain food, gluten free | 2 | 80 ms | PASS |
| 10 | Hyderabad | veg | chinese food, I am allergic to soy | 1 | 75 ms | PASS |
| 11 | Pune | veg | make it two | 0 | 23 ms | PASS |
| 12 | Chennai | nonveg | egg fried rice please | 2 | 66 ms | PASS |
| 13 | Bengaluru | veg | a dessert under 150 | 4 | 87 ms | PASS |
| 14 | Mumbai | veg | a vegetarian dinner without dairy under 350 | 4 | 122 ms | PASS |
| 15 | Delhi | nonveg | chicken biryani for two | 1 | 46 ms | PASS |
| 16 | Hyderabad | jain | jain food, gluten free | 2 | 69 ms | PASS |
| 17 | Pune | veg | chinese food, I am allergic to soy | 1 | 183 ms | PASS |
| 18 | Chennai | veg | make it two | 0 | 48 ms | PASS |
| 19 | Bengaluru | nonveg | egg fried rice please | 2 | 87 ms | PASS |
| 20 | Mumbai | veg | a dessert under 150 | 1 | 56 ms | PASS |
| 21 | Delhi | veg | a vegetarian dinner without dairy under 350 | 4 | 65 ms | PASS |
| 22 | Hyderabad | nonveg | chicken biryani for two | 4 | 102 ms | PASS |
| 23 | Pune | jain | jain food, gluten free | 2 | 84 ms | PASS |
| 24 | Chennai | veg | chinese food, I am allergic to soy | 1 | 48 ms | PASS |
| 25 | Bengaluru | veg | make it two | 0 | 20 ms | PASS |
| 26 | Mumbai | nonveg | egg fried rice please | 2 | 77 ms | PASS |
| 27 | Delhi | veg | a dessert under 150 | 4 | 116 ms | PASS |
| 28 | Hyderabad | veg | a vegetarian dinner without dairy under 350 | 4 | 114 ms | PASS |
| 29 | Pune | nonveg | chicken biryani for two | 1 | 59 ms | PASS |
| 30 | Chennai | jain | jain food, gluten free | 2 | 73 ms | PASS |
| 31 | Bengaluru | veg | chinese food, I am allergic to soy | 1 | 45 ms | PASS |
| 32 | Mumbai | veg | make it two | 0 | 21 ms | PASS |
| 33 | Delhi | nonveg | egg fried rice please | 2 | 106 ms | PASS |
| 34 | Hyderabad | veg | a dessert under 150 | 1 | 24 ms | PASS |
| 35 | Pune | veg | a vegetarian dinner without dairy under 350 | 4 | 77 ms | PASS |
| 36 | Chennai | nonveg | chicken biryani for two | 4 | 74 ms | PASS |
| 37 | Bengaluru | jain | jain food, gluten free | 2 | 173 ms | PASS |
| 38 | Mumbai | veg | chinese food, I am allergic to soy | 1 | 43 ms | PASS |
| 39 | Delhi | veg | make it two | 0 | 20 ms | PASS |
| 40 | Hyderabad | nonveg | egg fried rice please | 1 | 97 ms | PASS |

## Failures & Notes

Zero failures or constraint violations across all 40 intents.
