---
name: daniel-research
description: Get facts from web pages with a real Chrome over CDP, one tab per agent, with parallel agents for independent subjects. Use when the user asks to use Chrome or a real browser, or when the facts sit on script-heavy app pages, results pages, or official sites that web_fetch cannot read.
---

# /daniel-research

## 1. Ask first

Before you start agents, ask about each unclear input: a date with no month,
a place with two meanings, a count with no unit. A wrong guess wastes every
agent run.

Also ask whether agents may take a step with side effects that the data sits
behind: a seat hold, a cart, an order or a login. A subagent does not get the
user's permission from your conversation, and auto mode blocks it at that
step. Put the permission in the brief, or do that step yourself.

## 2. Open a tab

- Use the `stealth-chrome` MCP server. Load its tools in one ToolSearch call:
  `select:mcp__stealth-chrome__new_page,mcp__stealth-chrome__navigate_page,mcp__stealth-chrome__take_screenshot,mcp__stealth-chrome__evaluate_script,mcp__stealth-chrome__click,mcp__stealth-chrome__take_snapshot,mcp__stealth-chrome__close_page,mcp__stealth-chrome__list_pages,mcp__stealth-chrome__list_network_requests`.
- `chrome-devtools` needs a Chrome already on port 9222. If `list_pages`
  fails, use `stealth-chrome`. Do not try to start a Chrome.
- Open your own tab with `new_page`, and set `isolatedContext` to your own
  label. Agents in one Chrome share cookies, so on ticket sites one agent's
  order cancels another's. Pass its `pageId` on every call. Close it when
  you are done. Never touch a tab you did not open.
- At most 2 sessions can use `stealth-chrome` at the same time, each with its
  own Chrome. All agents of one session share its connection. The second
  Chrome has its own profile, so logins from the first are not there.
- "All 2 stealth Chromes are in use by other sessions", or "Could not
  connect to Chrome" with cause "Target closed", means that other sessions
  hold the browser. Do not kill their processes. Use the web search and web
  fetch tools instead, and say in the report that you used no live browser.
- If a result says that page ids changed after a reconnect, call
  `list_pages` again and use the new ids.

## 3. Get to the data

- Before you read pages one by one, find the site's API or form flow. Open
  one page and run `list_network_requests`. Then write one `evaluate_script`
  that reads every item with same-origin `fetch`. When the data renders by
  script, load each page in a hidden same-origin iframe and read its DOM.
  Read many items in one call.
- Build the URL. Put the full request in the query text, plus the
  language and currency or unit parameters (for Google: `hl=en`, `curr=EUR`).
  This is faster and more stable than filling in forms.
- Check that the page applied every input. Some sites ignore URL
  parameters and show "No results" or default values. Take a screenshot and
  read the input fields. If an input was ignored, move it into the query text.
- The browser IP can be in a different country from the user. A consent
  page or a different locale can show first. Click "Reject all", then set
  the locale in the URL.
- To open a sub-view (a tab, a detail panel), read the links with
  `evaluate_script` and go to the matching `href`. Do not click through.
  Links often encode the view in a parameter, so decode it if you need to.
- Ask the site for the real quantity (for example 2 people, or a full
  date range). Multiply a unit price only if the site cannot do it, and
  then say that you multiplied.

## 4. Read the page

- On script-heavy app pages, `take_snapshot` often returns only the root
  node. Read the text with
  `evaluate_script` → `() => document.body.innerText.slice(0, 6000)`, and use
  `take_screenshot` for layout.
- `wait_for` can time out while the data is already on screen. Take a
  screenshot before you retry.
- For a big snapshot, save it to a file and grep it (5 s timeout).
- Read values from the result rows. Summary headers ("from X", "starting
  at") often match no row.
- Check the item's own title or label on each result page, not only on the
  listing. A listing parser can attach a row to the wrong item.
- Some views ignore your inputs and show general data (explore and
  inspiration pages). Label that data as indicative only.

## 5. When the official site lacks the data

- Look at the site's structure before you say "not there". On WordPress
  sites, `/wp-json/wp/v2/pages` and `/wp-json/wp/v2/posts` list every page.
  Search them for the keywords in the local language too.
- Report what you checked and what was missing. Give a second way to get
  the data (phone, email, a third-party page).
- Official pages can be out of date. Check the page date, compare it with a
  newer second source, and use the newest value.
- AI search summaries and rate-limited search tools give unverified
  values. Mark them "unverified" in the report.

## 6. Fan out

- Start one agent for each site, in parallel. Split by site, not by date
  or another data slice: two agents on one site learn it twice. Each agent
  works in its own tab and isolated context of the same Chrome.
- Give every agent the same brief: the goal, the constraints, a baseline
  to beat, the tool list from step 2, the URL patterns, ids and counting
  method that worked, a budget of about 40 browser calls, and one output
  row format.
- Also put in the brief: close your own tabs when you are done, and never
  run `stealth-chrome release`. It drops the connection for the whole
  session, so the other agents lose it too.
- Use Sonnet for browsing agents. An agent takes about 8 to 10 minutes.
- Merge the rows into one table. Rank by the user's measure, and state
  any adjustments you made (part days, unit conversions).

## 7. Clean up

Always do this before the report, also when the research failed or stopped
early. A session that keeps its Chrome blocks other sessions.

1. Wait until all agents are done.
2. Close every tab you opened with `close_page`. The last open tab cannot be
   closed, so leave it.
3. In the main session, run `stealth-chrome release` in Bash. It frees only
   your session's Chrome. The next browser call connects again.

A Chrome is also freed automatically after 20 minutes without a browser
call. That is a safety net and does not replace this step.

## 8. Report

Give every value with its source URL and the date you read it. Mark each
value as shown on the page, calculated by you, or unverified.
