import { describe, expect, it } from "vitest";
import { Store, importLegacy } from "../src/core/store";
import { parseInput } from "../src/core/parser";

const names = (s: Store) => s.tasks.map((t) => t.content);

describe("parser", () => {
  it("tách mã ưu tiên, giờ, ngày", () => {
    const p = parseInput("Họp nhóm -gq -14:30 -07/12", new Date(2026, 11, 5));
    expect(p.clean).toBe("Họp nhóm");
    expect(p.quadrant).toBe(1);
    expect(p.dueAt).toEqual(new Date(2026, 11, 7, 14, 30));
  });
  it("chỉ ngày -> 06:00; chỉ giờ -> hôm nay", () => {
    expect(parseInput("a -01/02", new Date(2026, 0, 1)).dueAt).toEqual(new Date(2026, 1, 1, 6, 0));
    expect(parseInput("a -9:05", new Date(2026, 0, 1)).dueAt).toEqual(new Date(2026, 0, 1, 9, 5));
  });
  it("bỏ qua giờ/ngày không hợp lệ", () => {
    expect(parseInput("a -25:00").dueAt).toBeNull();
    expect(parseInput("a -1/13").dueAt).toBeNull();
  });
});

describe("task", () => {
  it("ưu tiên: gq lên trước, không đặt xuống cuối; tick xong rớt xuống", () => {
    const s = new Store();
    s.addFromText("none"); s.addFromText("kk -kk"); s.addFromText("gq -gq");
    expect(names(s)).toEqual(["gq", "kk", "none"]);
    s.toggleDone(s.tasks[0]);
    expect(names(s)).toEqual(["kk", "none", "gq"]);
  });
  it("xoá mềm và khôi phục", () => {
    const s = new Store();
    const t = s.addFromText("a")!;
    s.deleteTask(t);
    expect(s.tasks).toHaveLength(0);
    expect(s.deleted).toHaveLength(1);
    s.restoreTask(t);
    expect(names(s)).toEqual(["a"]);
  });
  it("sửa bằng chuỗi gõ tắt tái tạo", () => {
    const s = new Store();
    const t = s.addFromText("việc -kq -08:00 -01/01")!;
    expect(s.rawText(t)).toBe("việc -kq -08:00 -01/01");
  });
  it("dueTasks chỉ lấy task quá hạn chưa báo", () => {
    const s = new Store();
    const t = s.addFromText("a -00:00")!;
    expect(s.dueTasks(new Date(2100, 0, 1))).toEqual([t]);
    s.markNotified(t);
    expect(s.dueTasks(new Date(2100, 0, 1))).toEqual([]);
  });
});

describe("group", () => {
  const setup = () => {
    const s = new Store();
    const a = s.addFromText("a")!, b = s.addFromText("b")!, c = s.addFromText("c")!;
    return { s, a, b, c };
  };
  it("tạo group đưa task vào, header nằm trên task", () => {
    const { s, a } = setup();
    const h = s.createGroup(a)!;
    expect(names(s)[0]).toBe("New group");
    expect(names(s)[1]).toBe("a");
    expect(a.groupId).toBe(h.id);
  });
  it("kéo task vào group và ra khỏi group", () => {
    const { s, a, b } = setup();
    const h = s.createGroup(a)!;
    expect(s.dropTaskOn(b, h)).toBe(true);
    expect(s.members(h)).toHaveLength(2);
    const c = s.tasks.find((t) => t.content === "c")!;
    expect(s.dropTaskOn(b, c)).toBe(true); // thả lên task lẻ -> rời group
    expect(b.groupId).toBeNull();
  });
  it("group xong hết rớt xuống cuối, mở lại khi bỏ tick", () => {
    const { s, a } = setup();
    const h = s.createGroup(a)!;
    s.toggleDone(a);
    expect(s.tasks[s.tasks.length - 2]).toBe(h);
    expect(s.rows().find((r) => r.task === h)!.groupDone).toBe(true);
    expect(s.rows().find((r) => r.task === h)!.progress).toBe("1/1");
    s.toggleDone(a);
    expect(s.tasks[0]).toBe(h);
  });
  it("thu gọn ẩn thành viên; thả vào group thu gọn thì mở ra", () => {
    const { s, a, b } = setup();
    const h = s.createGroup(a)!;
    s.toggleCollapse(h);
    expect(s.rows().find((r) => r.task === a)!.hidden).toBe(true);
    s.dropTaskOn(b, h);
    expect(h.isCollapsed).toBe(false);
  });
  it("kéo group đổi chỗ có hysteresis", () => {
    const { s, a, b } = setup();
    const g1 = s.createGroup(a, "G1")!;
    const g2 = s.createGroup(b, "G2")!; // g2 tạo sau -> ở đầu
    expect(s.groups().map((g) => g.content)).toEqual(["G2", "G1"]);
    expect(s.dragGroupOver(g2, g1, false)).toBe(false); // đi xuống nhưng chưa qua nửa dưới
    expect(s.dragGroupOver(g2, g1, true)).toBe(true);
    expect(s.groups().map((g) => g.content)).toEqual(["G1", "G2"]);
    expect(s.dragGroupOver(g2, g1, true)).toBe(false); // giờ g2 ở dưới, đi lên cần nửa trên
  });
  it("group đã xong không đổi chỗ với group còn việc", () => {
    const { s, a, b } = setup();
    const g1 = s.createGroup(a)!, g2 = s.createGroup(b)!;
    s.toggleDone(a);
    expect(s.dragGroupOver(g2, g1, true)).toBe(false);
  });
  it("ungroup giữ task; deleteGroup đưa task sang đã xoá", () => {
    const { s, a, b } = setup();
    const g1 = s.createGroup(a)!;
    s.ungroup(g1);
    expect(a.groupId).toBeNull();
    expect(s.groups()).toHaveLength(0);
    const g2 = s.createGroup(b)!;
    s.deleteGroup(g2);
    expect(s.deleted.map((t) => t.content)).toEqual(["b"]);
    expect(s.groups()).toHaveLength(0);
  });
  it("task trỏ tới group không tồn tại thì tự ra ngoài", () => {
    const s = new Store();
    const t = s.addFromText("x")!;
    t.groupId = "ma";
    s.refresh();
    s.toggleDone(t);
    expect(t.groupId).toBeNull();
  });
});

describe("lưu/đọc & nhập từ WPF", () => {
  it("snapshot -> load giữ nguyên", () => {
    const s = new Store();
    const a = s.addFromText("a -gq")!;
    s.createGroup(a);
    s.deleteTask(s.addFromText("b")!);
    const s2 = new Store(JSON.parse(JSON.stringify(s.snapshot())));
    expect(names(s2)).toEqual(names(s));
    expect(s2.deleted).toHaveLength(1);
  });
  it("importLegacy đọc khoá PascalCase", () => {
    const json = JSON.stringify([
      { Id: "11111111-1111-1111-1111-111111111111", Content: "g", IsGroupHeader: true, Order: 0 },
      { Id: "22222222-2222-2222-2222-222222222222", Content: "t", Quadrant: 1, GroupId: "11111111-1111-1111-1111-111111111111", CreatedAt: "2026-12-01T08:00:00.123+07:00", DueAt: "2026-12-05T09:30:00" },
    ]);
    const t = importLegacy(json);
    const s = new Store({ version: 2, tasks: t, settings: { dark: false, pinned: false, autostart: false } });
    expect(names(s)).toEqual(["g", "t"]);
    expect(t[1].dueAt).toBe("2026-12-05T09:30:00");
    expect(t[1].createdAt).toBe("2026-12-01T08:00:00");
  });
});

describe("thống kê", () => {
  it("đếm theo ngày", () => {
    const s = new Store();
    const t = s.addFromText("a")!;
    s.toggleDone(t); s.addFromText("b");
    const last = s.stats("day").at(-1)!;
    expect(last.finished).toBe(1);
    expect(last.unfinished).toBe(1);
    expect(s.stats("week")).toHaveLength(8);
    expect(s.stats("month")).toHaveLength(6);
  });
});
