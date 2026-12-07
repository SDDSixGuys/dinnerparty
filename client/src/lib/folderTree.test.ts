import { describe, expect, it } from "vitest";
import type { FolderItem } from "../api/folders";
import {
  buildFolderTree,
  childFolders,
  descendantIds,
  flattenTree,
  folderAncestors,
} from "./folderTree";

function folder(id: string, parentId: string | null, name = id, sortOrder = 0): FolderItem {
  return {
    id,
    name,
    parentId,
    path: "",
    depth: 0,
    sortOrder,
    color: "",
    icon: "",
    createdAt: "",
    updatedAt: "",
  };
}

const ROOT = "root";
const folders = [
  folder(ROOT, null, "My Recipes"),
  folder("soups", ROOT, "Soups"),
  folder("baking", ROOT, "Baking"),
  folder("bread", "baking", "Bread"),
  folder("sourdough", "bread", "Sourdough"),
  folder("cakes", "baking", "Cakes"),
  folder("legacy", null, "Legacy"),
];

describe("childFolders", () => {
  it("lists top-level folders without the root, sorted by name", () => {
    expect(childFolders(folders, null, ROOT).map((f) => f.name)).toEqual([
      "Baking",
      "Legacy",
      "Soups",
    ]);
    expect(childFolders(folders, ROOT, ROOT)).toHaveLength(3);
  });

  it("lists children of a nested folder", () => {
    expect(childFolders(folders, "baking", ROOT).map((f) => f.id)).toEqual(["bread", "cakes"]);
  });

  it("respects sortOrder before name", () => {
    const list = [folder("a", ROOT, "Alpha", 2), folder("b", ROOT, "Beta", 1)];
    expect(childFolders(list, null, ROOT).map((f) => f.id)).toEqual(["b", "a"]);
  });
});

describe("buildFolderTree", () => {
  it("nests folders under their parents", () => {
    const tree = buildFolderTree(folders, ROOT);
    const baking = tree.find((n) => n.folder.id === "baking")!;
    expect(baking.children.map((c) => c.folder.id)).toEqual(["bread", "cakes"]);
    expect(baking.children[0].children[0].folder.id).toBe("sourdough");
  });

  it("flattens depth-first with levels", () => {
    const flat = flattenTree(buildFolderTree(folders, ROOT));
    expect(flat.map((f) => `${f.level}:${f.folder.id}`)).toEqual([
      "0:baking",
      "1:bread",
      "2:sourdough",
      "1:cakes",
      "0:legacy",
      "0:soups",
    ]);
  });
});

describe("folderAncestors", () => {
  it("returns the breadcrumb trail without the root", () => {
    expect(folderAncestors(folders, "sourdough", ROOT).map((f) => f.id)).toEqual([
      "baking",
      "bread",
      "sourdough",
    ]);
  });

  it("stops on corrupt parent cycles", () => {
    const cyclic = [folder("a", "b"), folder("b", "a")];
    expect(folderAncestors(cyclic, "a", ROOT).map((f) => f.id)).toEqual(["b", "a"]);
  });

  it("returns an empty trail for unknown folders", () => {
    expect(folderAncestors(folders, "nope", ROOT)).toEqual([]);
  });
});

describe("descendantIds", () => {
  it("includes the folder and everything beneath it", () => {
    expect([...descendantIds(folders, "baking")].sort()).toEqual(
      ["baking", "bread", "cakes", "sourdough"].sort()
    );
    expect([...descendantIds(folders, "soups")]).toEqual(["soups"]);
  });
});
