import { describe, expect, it } from "vitest";
import { detectDataFormat, findRecords, parseData, serializeData, xmlName } from "./formats";
import { flatten, inferValue, recordsToTable, tableToRecords, unflatten } from "./table";

const enc = (text: string) => new TextEncoder().encode(text);
const dec = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

describe("table model", () => {
  it("infers values only when nothing is lost", () => {
    expect(inferValue("42")).toBe(42);
    expect(inferValue("-3.5")).toBe(-3.5);
    expect(inferValue("007")).toBe("007");
    expect(inferValue("12.50")).toBe("12.50");
    expect(inferValue("true")).toBe(true);
    expect(inferValue("")).toBeNull();
  });

  it("flattens and unflattens nested objects", () => {
    const nested = { name: "Ana", address: { city: "Rosario", zip: "2000" }, tags: ["a", "b"], items: [{ id: 1 }, { id: 2 }] };
    const flat = flatten(nested);
    expect(flat).toEqual({
      name: "Ana",
      "address.city": "Rosario",
      "address.zip": "2000",
      tags: '["a","b"]',
      "items.0.id": 1,
      "items.1.id": 2,
    });
    expect(unflatten({ "a.b": 1, "list.0.x": 2 })).toEqual({ a: { b: 1 }, list: [{ x: 2 }] });
  });

  it("keeps first-seen column order across records", () => {
    const table = recordsToTable([{ a: 1 }, { b: 2, a: 3 }]);
    expect(table.columns).toEqual(["a", "b"]);
    expect(table.rows).toEqual([
      [1, null],
      [3, 2],
    ]);
    expect(tableToRecords(table)).toEqual([
      { a: 1, b: null },
      { a: 3, b: 2 },
    ]);
  });
});

describe("format detection", () => {
  it("detects by content and extension", () => {
    expect(detectDataFormat("x.bin", enc('[{"a":1}]'))).toBe("json");
    expect(detectDataFormat("x.bin", enc("<rows/>"))).toBe("xml");
    expect(detectDataFormat("x.txt", enc("a\tb\n1\t2"))).toBe("tsv");
    expect(detectDataFormat("data.yml", enc("a: 1"))).toBe("yaml");
    expect(detectDataFormat("x.csv", enc("a,b"))).toBe("csv");
    expect(detectDataFormat("book.xlsx", new Uint8Array([0x50, 0x4b, 3, 4]))).toBe("xlsx");
  });

  it("finds the records inside wrapper objects", () => {
    expect(findRecords({ data: { users: [{ a: 1 }, { a: 2 }] } })).toEqual([{ a: 1 }, { a: 2 }]);
    expect(findRecords({ a: 1 })).toEqual([{ a: 1 }]);
  });

  it("makes valid XML names", () => {
    expect(xmlName("first name")).toBe("first_name");
    expect(xmlName("1st")).toBe("_1st");
    expect(xmlName("año")).toBe("año");
  });
});

describe("conversions", () => {
  const csv = "nombre,edad,ciudad\nAna,31,Córdoba\n\"Pérez, Juan\",45,\n";

  it("parses CSV with quotes, accents and empty cells", async () => {
    const table = await parseData(enc(csv), "csv");
    expect(table.columns).toEqual(["nombre", "edad", "ciudad"]);
    expect(table.rows).toEqual([
      ["Ana", 31, "Córdoba"],
      ["Pérez, Juan", 45, null],
    ]);
  });

  it("round-trips CSV → JSON → YAML → XML → CSV", async () => {
    const table = await parseData(enc(csv), "csv");
    const json = await serializeData(table, "json");
    expect(JSON.parse(dec(json))[1]).toEqual({ nombre: "Pérez, Juan", edad: 45, ciudad: null });
    const fromJson = await parseData(json, "json");
    const yaml = await serializeData(fromJson, "yaml");
    const fromYaml = await parseData(yaml, "yaml");
    const xml = await serializeData(fromYaml, "xml");
    expect(dec(xml)).toContain("<nombre>Pérez, Juan</nombre>");
    const fromXml = await parseData(xml, "xml");
    const back = dec(await serializeData(fromXml, "csv"));
    expect(back.replace(/^﻿/, "")).toBe('nombre,edad,ciudad\r\nAna,31,Córdoba\r\n"Pérez, Juan",45,');
  });

  it("keeps nested JSON through a flat format", async () => {
    const json = enc(JSON.stringify({ results: [{ id: 1, user: { name: "Ana" } }] }));
    const table = await parseData(json, "json");
    expect(table.columns).toEqual(["id", "user.name"]);
    const tsv = await parseData(await serializeData(table, "tsv"), "tsv");
    expect(JSON.parse(dec(await serializeData(tsv, "json")))).toEqual([{ id: 1, user: { name: "Ana" } }]);
  });

  it("reads XML attributes and a single record", async () => {
    const table = await parseData(enc('<?xml version="1.0"?><items><item id="7"><name>Lápiz</name></item></items>'), "xml");
    expect(table.columns).toEqual(["name", "@id"]);
    expect(table.rows).toEqual([["Lápiz", 7]]);
  });

  it("writes and reads XLSX", async () => {
    const table = await parseData(enc(csv), "csv");
    const xlsx = await serializeData(table, "xlsx");
    expect(xlsx[0]).toBe(0x50);
    const back = await parseData(xlsx, "xlsx");
    expect(back.columns).toEqual(table.columns);
    expect(back.rows[0]).toEqual(["Ana", 31, "Córdoba"]);
  });

  it("rejects broken input", async () => {
    await expect(parseData(enc("{nope"), "json")).rejects.toThrow("parseFailed");
  });
});
