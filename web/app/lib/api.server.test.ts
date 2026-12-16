import { afterEach, describe, expect, it, vi } from "vitest";
import { makeUser } from "~/test/fixtures";
import { getCurrentUser, saveOnboardingRole } from "./api.server";

const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal("fetch", fetchMock);

afterEach(() => fetchMock.mockReset());

function jsonResponse(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { "content-type": "application/json", ...init.headers },
  });
}

const incoming = new Request("http://localhost/app", {
  headers: { cookie: "token=abc", "x-forwarded-for": "203.0.113.7" },
});

describe("backend fetch", () => {
  it("forwards the cookie and client IP and calls the right URL", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ success: true, message: "" }));
    await saveOnboardingRole(incoming, "FOUNDER");

    const [url, init] = fetchMock.mock.calls[0];
    const headers = new Headers(init?.headers);
    expect(url).toBe("http://localhost:8000/onboarding/role");
    expect(headers.get("cookie")).toBe("token=abc");
    expect(headers.get("x-forwarded-for")).toBe("203.0.113.7");
    expect(headers.get("content-type")).toBe("application/json");
    expect(init?.body).toBe(JSON.stringify({ role: "FOUNDER" }));
  });

  it("reports a redirect to the backend login page as logged out", async () => {
    fetchMock.mockResolvedValue(
      new Response(null, { status: 302, headers: { location: "/auth/login" } }),
    );
    const result = await saveOnboardingRole(incoming, "FOUNDER");
    expect(result).toMatchObject({ status: 401, loggedOut: true });
  });

  it("turns network failures into a 503 instead of throwing", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const result = await saveOnboardingRole(incoming, "FOUNDER");
    expect(result.status).toBe(503);
    expect(result.data.success).toBe(false);
  });

  it("handles non-JSON error responses", async () => {
    fetchMock.mockResolvedValue(new Response("<html>boom</html>", { status: 502 }));
    const result = await saveOnboardingRole(incoming, "FOUNDER");
    expect(result).toMatchObject({ status: 502, data: { success: false } });
  });
});

describe("getCurrentUser", () => {
  it("returns a valid user and forwards Set-Cookie", async () => {
    const user = makeUser();
    fetchMock.mockResolvedValue(
      jsonResponse({ success: true, user }, { headers: { "set-cookie": "a=1" } }),
    );
    const result = await getCurrentUser(incoming);
    expect(result.user).toEqual(user);
    expect(result.setCookieHeaders).toEqual(["a=1"]);
  });

  it("returns null when signed out", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ success: false }, { status: 401 }));
    expect((await getCurrentUser(incoming)).user).toBeNull();
  });

  it("returns null (and logs) when the payload does not match the schema", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockResolvedValue(
      jsonResponse({ success: true, user: { ...makeUser(), email: "not-an-email" } }),
    );
    expect((await getCurrentUser(incoming)).user).toBeNull();
    expect(log).toHaveBeenCalled();
  });
});

describe("people API", () => {
  const person = {
    id: "665f1c2e8a1b2c3d4e5f6a7b", fullName: "Sana Qureshi", college: "IIT Delhi", city: "New Delhi",
    branch: "", year: "", bio: "", hoursPerWeek: null, currentGoal: "", skills: ["Figma"], pastWork: [],
    companion: null, isFollowing: false, isSaved: true, fit: [],
  };

  it("lists people with tab, query and cursor", async () => {
    const { listPeople } = await import("./api.server");
    fetchMock.mockResolvedValue(jsonResponse({ success: true, people: [person], nextCursor: null }));
    const result = await listPeople(incoming, { tab: "city", q: "fig", cursor: "abc" });

    expect(fetchMock.mock.calls[0][0]).toBe("http://localhost:8000/api/people?tab=city&q=fig&cursor=abc");
    expect(result).toEqual({ ok: true, status: 200, data: { success: true, people: [person], nextCursor: null } });
  });

  it("refuses a person payload with unexpected fields' types", async () => {
    const { getPerson } = await import("./api.server");
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockResolvedValue(jsonResponse({ success: true, person: { ...person, skills: "Figma" } }));
    expect((await getPerson(incoming, person.id)).ok).toBe(false);
  });

  it("passes backend errors through", async () => {
    const { getPerson } = await import("./api.server");
    fetchMock.mockResolvedValue(jsonResponse({ success: false, message: "Person not found." }, { status: 404 }));
    expect(await getPerson(incoming, "x")).toEqual({ ok: false, status: 404, message: "Person not found." });
  });

  it.each([
    ["follow", true, "PUT", "following"],
    ["follow", false, "DELETE", "following"],
    ["save", true, "PUT", "saved"],
    ["save", false, "DELETE", "saved"],
  ] as const)("%s on=%s uses %s", async (relation, on, method, key) => {
    const { setPersonRelation } = await import("./api.server");
    fetchMock.mockResolvedValue(jsonResponse({ success: true, [key]: on }));
    const result = await setPersonRelation(incoming, "abc", relation, on);
    expect(fetchMock.mock.calls[0][0]).toBe(`http://localhost:8000/api/people/abc/${relation}`);
    expect(fetchMock.mock.calls[0][1]?.method).toBe(method);
    expect(result).toEqual({ ok: true, status: 200, data: on });
  });

  it("sends profile edits as PATCH with hours as a number or null", async () => {
    const { updateMyProfile } = await import("./api.server");
    fetchMock.mockResolvedValue(jsonResponse({ success: true, profile: {} }));
    await updateMyProfile(incoming, { bio: "Hi", hoursPerWeek: "" });
    expect(fetchMock.mock.calls[0][1]?.method).toBe("PATCH");
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ bio: "Hi", hoursPerWeek: null });

    await updateMyProfile(incoming, { bio: "Hi" });
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ bio: "Hi" }); // unsent stays unsent
  });
});
