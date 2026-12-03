import { describe, expect, it } from "vitest";
import {
  applyEvent,
  availableEvents,
  revisionRoundsLeft,
  TransitionError,
  type ItemState,
} from "./content-status";

const fullChecklist = { factsVerified: true, readabilityChecked: true, toneMatchesBrief: true };

function item(overrides: Partial<ItemState> = {}): ItemState {
  return { status: "PLANNED", revisionCount: 0, extraRoundsGranted: 0, latestVersionId: "v1", ...overrides };
}

function expectError(fn: () => unknown, code: TransitionError["code"]) {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(TransitionError);
    expect((e as TransitionError).code).toBe(code);
    return;
  }
  throw new Error(`Expected TransitionError ${code}`);
}

describe("happy path (UC-3 → UC-6)", () => {
  it("goes Planned → Drafting → Client Review → Approved → Delivered", () => {
    let state = item();
    state = { ...state, ...applyEvent(state, { type: "START_DRAFT" }, "EDITOR") };
    expect(state.status).toBe("DRAFTING");

    state = { ...state, ...applyEvent(state, { type: "SUBMIT_FOR_REVIEW", checklist: fullChecklist }, "EDITOR") };
    expect(state.status).toBe("CLIENT_REVIEW");

    const approved = applyEvent(state, { type: "APPROVE", versionId: "v1" }, "CLIENT");
    expect(approved).toMatchObject({ status: "APPROVED", approvedVersionId: "v1" });

    expect(applyEvent({ ...state, ...approved }, { type: "MARK_DELIVERED" }, "EDITOR").status).toBe("DELIVERED");
  });
});

describe("FR-23 editorial checklist", () => {
  it("blocks submission until all three checks are confirmed", () => {
    expectError(
      () =>
        applyEvent(
          item({ status: "DRAFTING" }),
          { type: "SUBMIT_FOR_REVIEW", checklist: { ...fullChecklist, toneMatchesBrief: false } },
          "EDITOR",
        ),
      "CHECKLIST_INCOMPLETE",
    );
  });

  it("blocks submission when there is no text", () => {
    expectError(
      () =>
        applyEvent(
          item({ status: "DRAFTING", latestVersionId: null }),
          { type: "SUBMIT_FOR_REVIEW", checklist: fullChecklist },
          "EDITOR",
        ),
      "NO_VERSION",
    );
  });
});

describe("FR-25 approval", () => {
  it("only the client can approve", () => {
    expectError(() => applyEvent(item({ status: "CLIENT_REVIEW" }), { type: "APPROVE", versionId: "v1" }, "EDITOR"), "FORBIDDEN_ROLE");
    expectError(() => applyEvent(item({ status: "CLIENT_REVIEW" }), { type: "APPROVE", versionId: "v1" }, "ADMIN"), "FORBIDDEN_ROLE");
  });

  it("rejects approval of a version that is no longer the latest", () => {
    expectError(
      () => applyEvent(item({ status: "CLIENT_REVIEW", latestVersionId: "v2" }), { type: "APPROVE", versionId: "v1" }, "CLIENT"),
      "STALE_VERSION",
    );
  });
});

describe("FR-26 / FR-27 revision rounds", () => {
  const review = (revisionCount: number, extraRoundsGranted = 0) =>
    item({ status: "CLIENT_REVIEW", revisionCount, extraRoundsGranted });
  const request = { type: "REQUEST_REVISION", comment: "Please shorten the intro." } as const;

  it("requires a comment of at least 10 characters", () => {
    expectError(() => applyEvent(review(0), { type: "REQUEST_REVISION", comment: "  too short  " }, "CLIENT"), "COMMENT_TOO_SHORT");
  });

  it("counts the first and second requests as revision rounds", () => {
    expect(applyEvent(review(0), request, "CLIENT")).toMatchObject({ status: "REVISION_REQUESTED", revisionCount: 1 });
    expect(applyEvent(review(1), request, "CLIENT")).toMatchObject({ status: "REVISION_REQUESTED", revisionCount: 2 });
  });

  it("sends the third request to the agency without counting it", () => {
    const changes = applyEvent(review(2), request, "CLIENT");
    expect(changes.status).toBe("AWAITING_AGENCY_DECISION");
    expect(changes.revisionCount).toBeUndefined();
  });

  it("admin grant turns the request into a counted round", () => {
    const changes = applyEvent(item({ status: "AWAITING_AGENCY_DECISION", revisionCount: 2 }), { type: "GRANT_EXTRA_ROUND" }, "ADMIN");
    expect(changes).toMatchObject({ status: "REVISION_REQUESTED", revisionCount: 3, extraRoundsGranted: 1 });
  });

  it("admin decline returns the item to client review", () => {
    expect(applyEvent(item({ status: "AWAITING_AGENCY_DECISION" }), { type: "DECLINE_EXTRA_ROUND" }, "ADMIN").status).toBe("CLIENT_REVIEW");
  });

  it("after one granted round, the fourth request needs another decision", () => {
    expect(revisionRoundsLeft({ revisionCount: 3, extraRoundsGranted: 1 })).toBe(0);
    expect(applyEvent(review(3, 1), request, "CLIENT").status).toBe("AWAITING_AGENCY_DECISION");
  });
});

describe("FR-30 delivery", () => {
  it("only approved items can be marked delivered", () => {
    expectError(() => applyEvent(item({ status: "CLIENT_REVIEW" }), { type: "MARK_DELIVERED" }, "EDITOR"), "INVALID_TRANSITION");
  });
});

describe("cancel", () => {
  it("cannot cancel approved or delivered work", () => {
    expectError(() => applyEvent(item({ status: "APPROVED" }), { type: "CANCEL" }, "ADMIN"), "INVALID_TRANSITION");
    expectError(() => applyEvent(item({ status: "DELIVERED" }), { type: "CANCEL" }, "ADMIN"), "INVALID_TRANSITION");
  });
});

describe("availableEvents", () => {
  it("shows the client only approve and revise during review", () => {
    expect(availableEvents("CLIENT_REVIEW", "CLIENT").sort()).toEqual(["APPROVE", "REQUEST_REVISION"]);
  });
  it("shows the editor nothing while the client reviews", () => {
    expect(availableEvents("CLIENT_REVIEW", "EDITOR")).toEqual([]);
  });
});
