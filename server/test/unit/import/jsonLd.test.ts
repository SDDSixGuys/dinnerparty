import { describe, expect, it } from "vitest";
import {
  JsonLdRecipeExtractor,
  parseDurationMinutes,
  parseYield,
} from "../../../src/services/import/JsonLdRecipeExtractor";
import { RecipeNormalizer } from "../../../src/services/import/RecipeNormalizer";

const page = (jsonLd: unknown, extraHead = "") => ({
  url: "https://food.example.com/recipes/pasta/",
  html: `<!doctype html><html><head><title>Site</title>${extraHead}
<script type="application/ld+json">${typeof jsonLd === "string" ? jsonLd : JSON.stringify(jsonLd)}</script>
</head><body><p>hi</p></body></html>`,
});

const extract = async (p: { url: string; html: string }) => {
  const raw = await new JsonLdRecipeExtractor().extract(p);
  return raw && new RecipeNormalizer().normalize(raw, p.url);
};

describe("parseDurationMinutes", () => {
  it.each([
    ["PT1H30M", 90],
    ["PT45M", 45],
    ["PT0.5H", 30],
    ["P1DT2H", 1560],
    ["PT90S", 2],
    ["1 hour 15 mins", 75],
    ["20 minutes", 20],
    [15, 15],
  ])("%s -> %d", (v, n) => expect(parseDurationMinutes(v)).toBe(n));

  it("returns undefined for junk", () => {
    expect(parseDurationMinutes("PT")).toBeUndefined();
    expect(parseDurationMinutes("soon")).toBeUndefined();
    expect(parseDurationMinutes(null)).toBeUndefined();
  });
});

describe("parseYield", () => {
  it.each([
    [4, 4],
    ["4", 4],
    ["4 servings", 4],
    ["Serves 4-6", 4],
    [["4", "4 servings"], 4],
    ["Makes 24 cookies", 24],
  ])("%j -> %d", (v, n) => expect(parseYield(v)).toBe(n));
});

describe("JsonLdRecipeExtractor", () => {
  it("reads a Yoast/WordPress @graph with @id references and ImageObject", async () => {
    const graph = {
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "WebSite", "@id": "https://food.example.com/#website", name: "Food" },
        {
          "@type": "ImageObject",
          "@id": "https://food.example.com/#primaryimage",
          url: "/wp-content/uploads/pasta.jpg",
        },
        {
          "@type": "Recipe",
          name: "Weeknight Pasta &amp; Peas",
          description: "<p>Quick and <strong>easy</strong>.</p>",
          image: { "@id": "https://food.example.com/#primaryimage" },
          recipeYield: ["4", "4 servings"],
          prepTime: "PT10M",
          cookTime: "PT20M",
          recipeCuisine: ["Italian"],
          recipeCategory: "Main Course",
          recipeIngredient: ["200g spaghetti", "1 cup frozen peas", "Parmesan, to serve"],
          recipeInstructions: [
            { "@type": "HowToStep", text: "Boil the pasta.", name: "Boil the pasta." },
            { "@type": "HowToStep", text: "Add peas for the last 2 minutes.", name: "Peas" },
          ],
        },
      ],
    };
    const r = await extract(page(graph));
    expect(r).toMatchObject({
      title: "Weeknight Pasta & Peas",
      description: "Quick and easy.",
      imageUrl: "https://food.example.com/wp-content/uploads/pasta.jpg",
      servings: 4,
      prepTimeMinutes: 10,
      cookTimeMinutes: 20,
      totalTimeMinutes: 30,
      cuisine: "Italian",
      course: "Main Course",
    });
    expect(r?.ingredients).toEqual([
      { quantity: 200, unit: "g", name: "spaghetti" },
      { quantity: 1, unit: "cup", name: "frozen peas" },
      { name: "Parmesan, to serve" },
    ]);
    expect(r?.instructions).toEqual([
      { stepNumber: 1, text: "Boil the pasta." },
      { stepNumber: 2, text: "Add peas for the last 2 minutes.", stepName: "Peas" },
    ]);
  });

  it("handles an array root, array @type, HowToSection groups and image arrays", async () => {
    const data = [
      { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [] },
      {
        "@context": "https://schema.org",
        "@type": ["Recipe", "NewsArticle"],
        name: "Layer Cake",
        image: ["https://cdn.example.com/cake-1x1.jpg", "https://cdn.example.com/cake-16x9.jpg"],
        totalTime: "PT2H15M",
        recipeYield: "12",
        recipeIngredient: ["2 ¼ cups flour"],
        recipeInstructions: [
          {
            "@type": "HowToSection",
            name: "For the sponge",
            itemListElement: [
              { "@type": "HowToStep", text: "Cream butter and sugar." },
              { "@type": "HowToStep", text: "Fold in flour." },
            ],
          },
          {
            "@type": "HowToSection",
            name: "To decorate",
            itemListElement: [{ "@type": "HowToStep", text: "Ice the cake." }],
          },
        ],
      },
    ];
    const r = await extract(page(data));
    expect(r?.title).toBe("Layer Cake");
    expect(r?.imageUrl).toBe("https://cdn.example.com/cake-1x1.jpg");
    expect(r?.totalTimeMinutes).toBe(135);
    expect(r?.servings).toBe(12);
    expect(r?.ingredients).toEqual([{ quantity: 2.25, unit: "cup", name: "flour" }]);
    expect(r?.instructions).toEqual([
      { stepNumber: 1, text: "Cream butter and sugar.", group: "For the sponge" },
      { stepNumber: 2, text: "Fold in flour.", group: "For the sponge" },
      { stepNumber: 3, text: "Ice the cake.", group: "To decorate" },
    ]);
  });

  it("splits a single instruction string and tolerates raw newlines in the JSON", async () => {
    const json = `{"@context":"https://schema.org","@type":"Recipe","name":"Toast",
      "image":"https://img.example.com/t.jpg",
      "recipeIngredient":["2 slices bread"],
      "recipeInstructions":"Toast the bread.
Butter it."}`;
    const r = await extract(page(json));
    expect(r?.instructions.map((s) => s.text)).toEqual(["Toast the bread.", "Butter it."]);
  });

  it("returns null when there is no Recipe node", async () => {
    expect(
      await new JsonLdRecipeExtractor().extract(page({ "@type": "Article", name: "News" }))
    ).toBeNull();
    expect(
      await new JsonLdRecipeExtractor().extract({
        url: "https://x.example/",
        html: "<html></html>",
      })
    ).toBeNull();
    expect(await new JsonLdRecipeExtractor().extract(page("{not json"))).toBeNull();
  });
});
