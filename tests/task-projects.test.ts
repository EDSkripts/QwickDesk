import { describe, expect, it } from "vitest";
import { canBeAssigned, canManageProject, canSeeProject } from "@/lib/task-projects";

const team = { visibility: "TEAM" as const, ownerId: "a", memberIds: [] };
const priv = { visibility: "PRIVATE" as const, ownerId: "a", memberIds: ["b"] };
const shared = { visibility: "SHARED" as const, ownerId: "a", memberIds: ["b"] };

describe("Projekt-Sichtbarkeit", () => {
  it("Team-Projekt sieht jeder", () => expect(canSeeProject(team, "x")).toBe(true));
  it("Privat nur der Ersteller – auch eingetragene Mitglieder nicht", () => {
    expect(canSeeProject(priv, "a")).toBe(true);
    expect(canSeeProject(priv, "b")).toBe(false);
    expect(canSeeProject(priv, "x")).toBe(false);
  });
  it("Geteilt: Ersteller + Mitglieder", () => {
    expect(canSeeProject(shared, "a")).toBe(true);
    expect(canSeeProject(shared, "b")).toBe(true);
    expect(canSeeProject(shared, "x")).toBe(false);
  });
  it("Verwalten: Ersteller immer, Admins nur bei Team-Projekten", () => {
    expect(canManageProject(shared, "a", false)).toBe(true);
    expect(canManageProject(shared, "x", true)).toBe(false);
    expect(canManageProject(team, "x", true)).toBe(true);
    expect(canManageProject(team, "x", false)).toBe(false);
  });
  it("Zuweisen nur an Personen, die das Projekt sehen", () => {
    expect(canBeAssigned(shared, "b")).toBe(true);
    expect(canBeAssigned(shared, "x")).toBe(false);
  });
});
