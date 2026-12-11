import { describe, expect, it } from "vitest";
import {
  wouldCreateDependencyCycle,
  type DependencyEdge,
} from "../../src/modules/tasks/task-dependency.model.js";

describe("Task Dependency Cycle Detection (Unit)", () => {
  it("rejects direct self-dependency (A -> A)", () => {
    expect(wouldCreateDependencyCycle([], "A", "A")).toBe(true);
  });

  it("detects a 2-node cycle (A -> B exists, adding B -> A)", () => {
    const edges: DependencyEdge[] = [{ taskId: "A", dependsOnTaskId: "B" }];
    expect(wouldCreateDependencyCycle(edges, "B", "A")).toBe(true);
  });

  it("detects a 3+ node transitive cycle (A -> B -> C -> D exists, adding D -> A)", () => {
    const edges: DependencyEdge[] = [
      { taskId: "A", dependsOnTaskId: "B" },
      { taskId: "B", dependsOnTaskId: "C" },
      { taskId: "C", dependsOnTaskId: "D" },
    ];
    expect(wouldCreateDependencyCycle(edges, "D", "A")).toBe(true);
    // Mid-chain reverse edge C -> A also creates a cycle A -> B -> C -> A
    expect(wouldCreateDependencyCycle(edges, "C", "A")).toBe(true);
  });

  it("allows a valid diamond DAG (A -> B, A -> C, B -> D, adding C -> D)", () => {
    const edges: DependencyEdge[] = [
      { taskId: "A", dependsOnTaskId: "B" },
      { taskId: "A", dependsOnTaskId: "C" },
      { taskId: "B", dependsOnTaskId: "D" },
    ];
    expect(wouldCreateDependencyCycle(edges, "C", "D")).toBe(false);
  });

  it("handles disconnected graph components properly", () => {
    const edges: DependencyEdge[] = [
      { taskId: "A", dependsOnTaskId: "B" },
      { taskId: "X", dependsOnTaskId: "Y" },
    ];
    // Connecting A's component to X's component is acyclic
    expect(wouldCreateDependencyCycle(edges, "B", "X")).toBe(false);
    // Closing loop inside X's component is cyclic
    expect(wouldCreateDependencyCycle(edges, "Y", "X")).toBe(true);
  });
});
