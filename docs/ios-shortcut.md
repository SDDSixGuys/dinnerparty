# iOS Shortcut: "Save to DinnerParty"

Imports the recipe open in Safari. Safari has already loaded the page (past any bot
protection), so the Shortcut reads the recipe from it and hands it to `/import`, where the
signed-in user confirms. Nothing is fetched server-side.

Flow: Safari → Share → Save to DinnerParty → JavaScript reads the page's schema.org Recipe
JSON-LD (or, if there is none, its visible text) → opens
`https://www.dinnerparty.us/import#url=…&recipe=…` → user taps "Save to my recipes" →
`POST /api/recipes/import-page`.

The payload travels in the URL fragment, which browsers never send to the server, so page
content stays out of CloudFront and Lambda access logs.

## Building it (once, by the maintainer)

1. Shortcuts app → **+** → rename it **Save to DinnerParty**.
2. Tap the **ⓘ** (details) button → turn on **Show in Share Sheet**. Under the share-sheet
   input types, keep only **Safari web pages**.
3. Add the action **Run JavaScript on Web Page**. Its input should be **Shortcut Input**.
   Replace its code with the script below.
4. Add the action **Open URLs**, with **Result of JavaScript** as its input.
5. Save.

To publish: in the Shortcuts library, long-press the shortcut → **Share** → **Copy iCloud
Link**. Anyone opening that link gets an **Add Shortcut** button.

## Each user's one-time setup

1. Open the iCloud link → **Add Shortcut**.
2. Settings → Apps → Shortcuts → Advanced → turn on **Allow Running Scripts** (required for
   the JavaScript action).
3. Be signed in to DinnerParty **in Safari**. A home-screen install of the app has its own
   sign-in, separate from Safari's.
4. The first time it runs on a site, iOS asks to allow access to that site: tap **Allow**.

## Script

```js
var APP = "https://www.dinnerparty.us/import";
// Same caps as the server's importPageSchema.
var MAX_RECIPE = 80000;
var MAX_TEXT = 20000;

function isRecipe(node) {
  var type = node && node["@type"];
  return [].concat(type || []).some(function (t) {
    return String(t).replace(/^.*[/:]/, "") === "Recipe";
  });
}

function findRecipe(node) {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (var i = 0; i < node.length; i++) {
      var found = findRecipe(node[i]);
      if (found) return found;
    }
    return null;
  }
  if (isRecipe(node)) return node;
  return findRecipe(node["@graph"]) || findRecipe(node.mainEntity);
}

var recipe = null;
document.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) {
  if (recipe) return;
  try {
    recipe = findRecipe(JSON.parse(s.textContent));
  } catch (e) {}
});

var params = new URLSearchParams({ url: location.href });
var json = recipe && JSON.stringify(recipe);
if (json && json.length <= MAX_RECIPE) params.set("recipe", json);
else params.set("text", (document.body.innerText || "").slice(0, MAX_TEXT));
completion(APP + "#" + params.toString());
```
