import { describe, expect, it } from "vitest";
import { Store, importLegacy } from "../src/core/store";
import { parseInput } from "../src/core/parser";
import { filterRows, filterToday, fold } from "../src/core/search";
import { fromLocalIso, toLocalIso } from "../src/core/time";
import { nextDue } from "../src/core/recur";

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

describe("parser: giờ/ngày bằng chữ", () => {
  const now = new Date(2026, 11, 5, 10, 0); // Thứ bảy 05/12/2026
  const p = (t: string) => parseInput(t, now);
  it("xx giờ yy phút (24h)", () => {
    expect(p("Họp -8 giờ 5 phút").dueAt).toEqual(new Date(2026, 11, 5, 8, 5));
    expect(p("Họp -20 giờ 30 phút").dueAt).toEqual(new Date(2026, 11, 5, 20, 30));
    expect(p("Họp -8 giờ").dueAt).toEqual(new Date(2026, 11, 5, 8, 0));
    expect(p("Họp -8 giờ 30").dueAt).toEqual(new Date(2026, 11, 5, 8, 30));
    expect(p("Họp -8h30").dueAt).toEqual(new Date(2026, 11, 5, 8, 30));
    expect(p("Họp -8 GIỜ 5 PHÚT").clean).toBe("Họp");
    expect(p("Họp -8 gio 5 phut").dueAt).toEqual(new Date(2026, 11, 5, 8, 5));
  });
  it("giờ không hợp lệ giữ nguyên chữ", () => {
    expect(p("a -25 giờ").dueAt).toBeNull();
    expect(p("a -25 giờ").clean).toBe("a -25 giờ");
  });
  it("phải có dấu - ngay trước, chữ thường không bị nhận", () => {
    expect(p("hẹn 8 giờ 5 phút").dueAt).toEqual(new Date(2026, 11, 5, 8, 5)); // giờ có đơn vị: không cần dấu -
    expect(p("hẹn thứ hai").dueAt).toBeNull();
    expect(p("hẹn ngày 15").dueAt).toBeNull();
    expect(p("5-8 giờ").dueAt).toBeNull();
  });
  it("ngày bằng chữ, thiếu giá trị lấy hiện tại", () => {
    expect(p("a -ngày 15 tháng 3 năm 2027").dueAt).toEqual(new Date(2027, 2, 15, 6, 0));
    expect(p("a -ngày 15 tháng 3").dueAt).toEqual(new Date(2026, 2, 15, 6, 0));
    expect(p("a -ngày 15").dueAt).toEqual(new Date(2026, 11, 15, 6, 0));
    expect(p("a -ngày 15/3/27").dueAt).toEqual(new Date(2027, 2, 15, 6, 0));
    expect(p("a -ngày 15/3").dueAt).toEqual(new Date(2026, 2, 15, 6, 0));
    expect(p("a -NGÀY 15 THÁNG 3").clean).toBe("a");
    expect(p("a -ngay 15 thang 3 nam 2027").dueAt).toEqual(new Date(2027, 2, 15, 6, 0));
  });
  it("dd/mm/yy và dd/mm/yyyy", () => {
    expect(p("a -25/12/27").dueAt).toEqual(new Date(2027, 11, 25, 6, 0));
    expect(p("a -25/12/2028").dueAt).toEqual(new Date(2028, 11, 25, 6, 0));
    expect(p("a -25/12").dueAt).toEqual(new Date(2026, 11, 25, 6, 0));
  });
  it("ngày không tồn tại giữ nguyên chữ", () => {
    expect(p("a -31/02").dueAt).toBeNull();
    expect(p("a -31/02").clean).toBe("a -31/02");
    expect(p("a -ngày 31 tháng 4").dueAt).toBeNull();
  });
  it("thứ trong tuần: lần tới, không tính hôm nay, không phân biệt hoa thường", () => {
    // Hôm nay thứ bảy
    expect(p("a -thứ hai").dueAt).toEqual(new Date(2026, 11, 7, 6, 0));
    expect(p("a -THỨ 2").dueAt).toEqual(new Date(2026, 11, 7, 6, 0));
    expect(p("a -thứ bảy").dueAt).toEqual(new Date(2026, 11, 12, 6, 0)); // hôm nay là thứ bảy -> tuần sau
    expect(p("a -thứ 7").dueAt).toEqual(new Date(2026, 11, 12, 6, 0));
    expect(p("a -chủ nhật").dueAt).toEqual(new Date(2026, 11, 6, 6, 0));
    expect(p("a -CHỦ NHẬT").clean).toBe("a");
    expect(p("a -cn").dueAt).toEqual(new Date(2026, 11, 6, 6, 0));
    expect(p("a -thu tu").dueAt).toEqual(new Date(2026, 11, 9, 6, 0));
    expect(p("a -thứ ba").dueAt).toEqual(new Date(2026, 11, 8, 6, 0));
    expect(p("a -thứ năm").dueAt).toEqual(new Date(2026, 11, 10, 6, 0));
    expect(p("a -thứ sáu").dueAt).toEqual(new Date(2026, 11, 11, 6, 0));
  });
  it("kết hợp thứ + giờ + ưu tiên, ngày cụ thể thắng thứ", () => {
    const r = p("Nộp báo cáo -thứ 6 -17 giờ 30 phút -gq");
    expect(r.clean).toBe("Nộp báo cáo");
    expect(r.quadrant).toBe(1);
    expect(r.dueAt).toEqual(new Date(2026, 11, 11, 17, 30));
    expect(p("a -thứ 2 -ngày 20").dueAt).toEqual(new Date(2026, 11, 20, 6, 0));
  });
  it("chuẩn hoá khoảng trắng và ký tự đặc biệt", () => {
    expect(p("  Họp \u00A0 nhóm   -8   giờ \t 5  phút  ").clean).toBe("Họp nhóm");
    expect(p("a \u2013gq").quadrant).toBe(1); // gạch ngang en dash
    expect(p("a -14\uFF1A30").dueAt).toEqual(new Date(2026, 11, 5, 14, 30)); // dấu : toàn góc
    expect(p("a -25\uFF0F12").dueAt).toEqual(new Date(2026, 11, 25, 6, 0));
    expect(p("a -thu\u0301\u0301 hai".normalize("NFD")).dueAt).toBeNull(); // rác -> không nhận bậy
    expect(p("a -th\u1ee9 hai".normalize("NFD")).dueAt).toEqual(new Date(2026, 11, 7, 6, 0)); // dấu tổ hợp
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
    const s = new Store({ version: 2, tasks: t, settings: { dark: false, pinned: false, autostart: false, sortMode: "priority", autoFit: true, lang: "vi", remindBefore: 0 } });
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

describe("parser: hôm nay / ngày mai", () => {
  const now = new Date(2026, 11, 31, 10, 0); // qua năm
  const p = (t: string) => parseInput(t, now);
  it("hôm nay, mai, mốt", () => {
    expect(p("a -hôm nay").dueAt).toEqual(new Date(2026, 11, 31, 6, 0));
    expect(p("a -ngày mai").dueAt).toEqual(new Date(2027, 0, 1, 6, 0));
    expect(p("a -mai -9 giờ").dueAt).toEqual(new Date(2027, 0, 1, 9, 0));
    expect(p("a -ngày mốt").dueAt).toEqual(new Date(2027, 0, 2, 6, 0));
    expect(p("a -ngày kia").dueAt).toEqual(new Date(2027, 0, 2, 6, 0));
    expect(p("a -NGÀY MAI").clean).toBe("a");
    expect(p("a -ngay mai").dueAt).toEqual(new Date(2027, 0, 1, 6, 0));
  });
  it("không có dấu - thì không nhận; ngày cụ thể thắng", () => {
    expect(p("việc ngày mai").dueAt).toBeNull();
    expect(p("a -mai -ngày 20").dueAt).toEqual(new Date(2026, 11, 20, 6, 0));
  });
});

describe("tìm kiếm", () => {
  const build = () => {
    const s = new Store();
    const a = s.addFromText("Viết báo cáo tuần")!; s.addFromText("Mua đồ ăn"); const c = s.addFromText("Gọi điện khách hàng")!;
    const g = s.createGroup(a, "Dự án Alpha")!; s.moveToGroup(c, g); s.toggleCollapse(g);
    return { s, g };
  };
  it("không phân biệt hoa thường/dấu, mọi từ phải khớp", () => {
    expect(fold("Đồ Ăn Tôi")).toBe("do an toi");
    const { s } = build();
    expect(filterRows(s.rows(), "mua DO an").map((r) => r.task.content)).toEqual(["Mua đồ ăn"]);
    expect(filterRows(s.rows(), "bao cao").map((r) => r.task.content)).toEqual(["Dự án Alpha", "Viết báo cáo tuần"]);
    expect(filterRows(s.rows(), "xyz")).toEqual([]);
  });
  it("khớp tên group thì hiện cả task trong group, kể cả khi thu gọn", () => {
    const { s } = build();
    expect(filterRows(s.rows(), "alpha").map((r) => r.task.content).sort()).toEqual(["Dự án Alpha", "Gọi điện khách hàng", "Viết báo cáo tuần"].sort());
    expect(filterRows(s.rows(), "alpha").every((r) => !r.hidden)).toBe(true);
  });
  it("từ khoá rỗng trả nguyên danh sách", () => {
    const { s } = build();
    expect(filterRows(s.rows(), "  ")).toHaveLength(s.rows().length);
  });
});

describe("hoàn tác", () => {
  it("undo xoá task, xoá group, thêm task", () => {
    const s = new Store();
    const a = s.addFromText("a")!;
    s.deleteTask(a);
    expect(s.tasks).toHaveLength(0);
    expect(s.undo()).toBe(true);
    expect(s.tasks.map((t) => t.content)).toEqual(["a"]);
    expect(s.deleted).toHaveLength(0);
    const g = s.createGroup(s.tasks[0])!;
    s.deleteGroup(g);
    expect(s.tasks).toHaveLength(0);
    s.undo();
    expect(s.groups()).toHaveLength(1);
    expect(s.tasks.find((t) => t.content === "a")!.groupId).toBe(g.id);
    s.undo(); s.undo();
    expect(s.tasks).toHaveLength(0); // đã quay về trước khi thêm
    expect(s.undo()).toBe(false);
  });
  it("thêm task rỗng không tạo bước hoàn tác", () => {
    const s = new Store();
    s.addFromText("   ");
    expect(s.canUndo).toBe(false);
  });
});

describe("group nâng cao", () => {
  it("tạo group rỗng, thêm việc thẳng vào group", () => {
    const s = new Store();
    const g = s.createEmptyGroup("Việc nhà");
    expect(s.groups()).toHaveLength(1);
    const t = s.addFromText("quét nhà", { groupId: g.id })!;
    expect(t.groupId).toBe(g.id);
    expect(s.addFromText("x", { groupId: "khong-ton-tai" })!.groupId).toBeNull();
    expect(s.rows().find((r) => r.task === g)!.progress).toBe("0/1");
  });
  it("hoàn thành / bỏ hoàn thành cả group", () => {
    const s = new Store();
    const g = s.createEmptyGroup();
    s.addFromText("a", { groupId: g.id }); s.addFromText("b", { groupId: g.id });
    s.setGroupDone(g, true);
    expect(s.members(g).every((m) => m.isDone && m.completedAt)).toBe(true);
    expect(s.rows().find((r) => r.task === g)!.groupDone).toBe(true);
    s.setGroupDone(g, false);
    expect(s.members(g).every((m) => !m.isDone && !m.completedAt)).toBe(true);
    s.undo();
    expect(s.members(g).every((m) => m.isDone)).toBe(true);
  });
  it("đổi màu group và dữ liệu cũ chưa có hue vẫn đọc được", () => {
    const s = new Store();
    const g = s.createEmptyGroup();
    s.setGroupHue(g, 150);
    const raw = JSON.parse(JSON.stringify(s.snapshot()));
    delete raw.tasks[0].hue;
    const s2 = new Store(raw);
    expect(s2.groups()[0].hue).toBeNull();
    expect(new Store(JSON.parse(JSON.stringify(s.snapshot()))).groups()[0].hue).toBe(150);
  });
});

describe("parser: buổi trong ngày và giờ không cần dấu -", () => {
  const now = new Date(2026, 11, 5, 10, 0); // thứ bảy
  const p = (t: string) => parseInput(t, now);
  it("9h, 21h, 10h30, 9 giờ nhận cả khi không có dấu -", () => {
    expect(p("họp 9h").dueAt).toEqual(new Date(2026, 11, 5, 9, 0));
    expect(p("họp 21h").dueAt).toEqual(new Date(2026, 11, 5, 21, 0));
    expect(p("họp 10h30").dueAt).toEqual(new Date(2026, 11, 5, 10, 30));
    expect(p("họp 9 giờ").dueAt).toEqual(new Date(2026, 11, 5, 9, 0));
    expect(p("họp 8 giờ 5 phút nhé").dueAt).toEqual(new Date(2026, 11, 5, 8, 5));
    expect(p("họp 21h").clean).toBe("họp");
    expect(p("họp -21h -ngày mai").dueAt).toEqual(new Date(2026, 11, 6, 21, 0));
  });
  it("không nhận nhầm: dính chữ, số lớn", () => {
    expect(p("5-8 giờ").dueAt).toBeNull();
    expect(p("v10h30").dueAt).toBeNull();
    expect(p("họp 25h").dueAt).toBeNull();
    expect(p("họp 25h").clean).toBe("họp 25h");
  });
  it("sáng/chiều/tối + nay/mai, không kèm giờ dùng giờ mặc định", () => {
    expect(p("a -sáng mai").dueAt).toEqual(new Date(2026, 11, 6, 6, 0));
    expect(p("a -chiều nay").dueAt).toEqual(new Date(2026, 11, 5, 18, 0));
    expect(p("a -trưa nay").dueAt).toEqual(new Date(2026, 11, 5, 12, 0));
    expect(p("a -tối mai").dueAt).toEqual(new Date(2026, 11, 6, 19, 0));
    expect(p("a -SÁNG MAI").clean).toBe("a");
    expect(p("a -chieu nay").dueAt).toEqual(new Date(2026, 11, 5, 18, 0));
    expect(p("a -chiều").dueAt).toEqual(new Date(2026, 11, 5, 18, 0)); // đứng riêng = hôm nay
    expect(p("a -sáng thứ 2").dueAt).toEqual(new Date(2026, 11, 7, 6, 0));
    expect(p("a -chiều ngày mai").dueAt).toEqual(new Date(2026, 11, 6, 18, 0));
  });
  it("buổi + giờ cụ thể đổi sang 24h", () => {
    expect(p("a -chiều nay -3 giờ").dueAt).toEqual(new Date(2026, 11, 5, 15, 0));
    expect(p("a -tối mai -9h30").dueAt).toEqual(new Date(2026, 11, 6, 21, 30));
    expect(p("a -sáng mai -9h").dueAt).toEqual(new Date(2026, 11, 6, 9, 0));
    expect(p("a -trưa -1 giờ").dueAt).toEqual(new Date(2026, 11, 5, 13, 0));
    expect(p("a -đêm nay -12 giờ").dueAt).toEqual(new Date(2026, 11, 5, 0, 0));
    expect(p("a -chiều nay -15 giờ").dueAt).toEqual(new Date(2026, 11, 5, 15, 0)); // đã là 24h
  });
  it("chữ thường chứa buổi không có dấu - thì không nhận", () => {
    expect(p("họp chiều nay").dueAt).toBeNull();
    expect(p("họp chiều nay").clean).toBe("họp chiều nay");
  });
});

describe("chấm đỏ quá hạn", () => {
  it("chỉ tính task có hẹn, quá giờ, chưa tick", () => {
    const s = new Store();
    const now = new Date(2026, 11, 5, 12, 0);
    expect(s.hasOverdue(now)).toBe(false);
    const a = s.addFromText("a -ngày 6")!;
    expect(s.hasOverdue(now)).toBe(false); // chưa tới giờ
    const b = s.addFromText("b -ngày 4")!;
    expect(s.hasOverdue(now)).toBe(true);
    s.markNotified(b);
    expect(s.hasOverdue(now)).toBe(true); // đã báo nhưng chưa tick vẫn còn chấm
    s.toggleDone(b);
    expect(s.hasOverdue(now)).toBe(false);
    s.setDue(a, new Date(2026, 11, 5, 11, 0));
    expect(s.hasOverdue(now)).toBe(true);
    s.deleteTask(a);
    expect(s.hasOverdue(now)).toBe(false);
  });
});

describe("sắp xếp: ưu tiên / giờ hẹn / A–Z", () => {
  const order = (s: Store) => s.tasks.map((t) => t.content);
  it("mặc định: Eisenhower trước, rồi giờ hẹn, rồi A–Z", () => {
    const s = new Store();
    s.addFromText("Zebra"); s.addFromText("Apple"); s.addFromText("Mận -gq -ngày 20"); s.addFromText("Cam -gq -ngày 10");
    s.addFromText("Bưởi -gq"); s.addFromText("Dưa -kk -ngày 1"); s.addFromText("Ổi -ngày 5");
    expect(order(s)).toEqual(["Cam", "Mận", "Bưởi", "Dưa", "Ổi", "Apple", "Zebra"]);
  });
  it("chế độ time: giờ hẹn trước rồi tới Eisenhower", () => {
    const s = new Store();
    s.updateSettings({ sortMode: "time" });
    s.addFromText("Mận -gq -ngày 20"); s.addFromText("Cam -kk -ngày 10"); s.addFromText("Bưởi -gq"); s.addFromText("Táo"); s.addFromText("Ổi -ngày 10 -gq");
    expect(order(s)).toEqual(["Ổi", "Cam", "Mận", "Bưởi", "Táo"]);
    s.updateSettings({ sortMode: "priority" });
    expect(order(s)).toEqual(["Ổi", "Mận", "Bưởi", "Cam", "Táo"]);
  });
  it("A–Z theo tiếng Việt, không phân biệt hoa thường", () => {
    const s = new Store();
    ["đào", "Cà chua", "ớt", "Ăn", "bánh"].forEach((t) => s.addFromText(t));
    expect(order(s)).toEqual(["Ăn", "bánh", "Cà chua", "đào", "ớt"]);
  });
  it("trong group cũng sắp xếp như vậy", () => {
    const s = new Store();
    const g = s.createEmptyGroup();
    ["c", "a -kk", "b -gq"].forEach((t) => s.addFromText(t, { groupId: g.id }));
    expect(s.members(g).map((t) => t.content)).toEqual(["b", "a", "c"]);
  });
});

describe("công việc lặp lại", () => {
  const now = new Date(2026, 11, 5, 10, 0); // thứ bảy 05/12/2026
  const p = (t: string) => parseInput(t, now);
  it("nhận các dạng lặp", () => {
    expect(p("a -hàng ngày").repeat).toEqual({ unit: "day", interval: 1 });
    expect(p("a -mỗi ngày").repeat).toEqual({ unit: "day", interval: 1 });
    expect(p("a -MỖI 2 TUẦN").repeat).toEqual({ unit: "week", interval: 2 });
    expect(p("a -hang thang").repeat).toEqual({ unit: "month", interval: 1 });
    expect(p("a -hàng năm").repeat).toEqual({ unit: "year", interval: 1 });
    expect(p("a -mỗi thứ 2").repeat).toEqual({ unit: "week", interval: 1, weekday: 1 });
    expect(p("a -hàng chủ nhật").repeat).toEqual({ unit: "week", interval: 1, weekday: 0 });
    expect(p("a -hàng ngày").clean).toBe("a");
    expect(p("hàng ngày tôi chạy").repeat).toBeNull(); // không có dấu -
  });
  it("ngày hẹn đầu tiên", () => {
    expect(p("a -mỗi thứ 2").dueAt).toEqual(new Date(2026, 11, 7, 6, 0)); // thứ 2 sắp tới
    expect(p("a -mỗi thứ 2 -9h").dueAt).toEqual(new Date(2026, 11, 7, 9, 0));
    expect(p("a -hàng ngày").dueAt).toEqual(new Date(2026, 11, 6, 6, 0)); // 06:00 hôm nay đã qua -> mai
    expect(p("a -hàng ngày -14h").dueAt).toEqual(new Date(2026, 11, 5, 14, 0)); // chưa qua -> hôm nay
    expect(p("a -hàng tuần -ngày 20").dueAt).toEqual(new Date(2026, 11, 20, 6, 0)); // ngày cụ thể giữ nguyên
  });
  it("tick xong sinh bản kế tiếp, bản cũ thành lịch sử", () => {
    const s = new Store();
    const t = s.addFromText("Họp giao ban -hàng ngày -ngày 1 tháng 1 năm 2100 -9h")!;
    s.toggleDone(t);
    expect(s.tasks.filter((x) => x.content === "Họp giao ban")).toHaveLength(2);
    const next = s.tasks.find((x) => !x.isDone && x.content === "Họp giao ban")!;
    expect(next.dueAt).toBe("2100-01-02T09:00:00");
    expect(next.repeat).toEqual({ unit: "day", interval: 1 });
    expect(t.repeat).toBeNull();
    s.undo();
    expect(s.tasks.filter((x) => x.content === "Họp giao ban")).toHaveLength(1);
  });
  it("tính kỳ kế tiếp: tuần/tháng/năm, thứ trong tuần, cuối tháng, bù kỳ trễ", () => {
    const n = new Date(2026, 0, 1);
    expect(nextDue(new Date(2100, 0, 31, 8, 0), { unit: "month", interval: 1 }, n)).toEqual(new Date(2100, 1, 28, 8, 0));
    expect(nextDue(new Date(2100, 0, 1, 8, 0), { unit: "week", interval: 2 }, n)).toEqual(new Date(2100, 0, 15, 8, 0));
    expect(nextDue(new Date(2100, 0, 1, 8, 0), { unit: "year", interval: 1 }, n)).toEqual(new Date(2101, 0, 1, 8, 0));
    // thứ 2 kế tiếp sau thứ 6 01/01/2100
    expect(nextDue(new Date(2100, 0, 1, 8, 0), { unit: "week", interval: 1, weekday: 1 }, n)).toEqual(new Date(2100, 0, 4, 8, 0));
    // quá hạn nhiều kỳ -> nhảy tới kỳ đầu tiên sau "bây giờ"
    expect(nextDue(new Date(2026, 0, 1, 8, 0), { unit: "day", interval: 1 }, new Date(2026, 0, 10, 12, 0))).toEqual(new Date(2026, 0, 11, 8, 0));
  });
  it("rawText tái tạo mã lặp để sửa", () => {
    const s = new Store();
    const t = s.addFromText("Đi chợ -mỗi thứ 7 -8h")!;
    expect(s.rawText(t)).toContain("-mỗi thứ 7");
    s.editFromText(t, s.rawText(t));
    expect(t.repeat).toEqual({ unit: "week", interval: 1, weekday: 6 });
    s.editFromText(t, "Đi chợ -9h");
    expect(t.repeat).toBeNull();
  });
});

describe("hẹn tuần sau / cuối tuần / tháng sau", () => {
  const now = new Date(2026, 11, 5, 10, 0); // thứ bảy 05/12/2026
  const p = (t: string) => parseInput(t, now);
  it("tuần sau = cùng thứ, 7 ngày nữa", () => {
    expect(p("a -tuần sau").dueAt).toEqual(new Date(2026, 11, 12, 6, 0));
    expect(p("a -TUẦN TỚI -9h").dueAt).toEqual(new Date(2026, 11, 12, 9, 0));
    expect(p("a -tuan sau").dueAt).toEqual(new Date(2026, 11, 12, 6, 0));
  });
  it("thứ N tuần sau = thứ N của tuần kế tiếp (tuần bắt đầu thứ 2)", () => {
    // hôm nay thứ bảy 05/12: tuần này thứ 2 = 30/11, nên thứ 2 của tuần sau = 07/12
    expect(p("a -thứ 2 tuần sau").dueAt).toEqual(new Date(2026, 11, 7, 6, 0));
    expect(p("a -thứ 6 tuần sau").dueAt).toEqual(new Date(2026, 11, 11, 6, 0));
    expect(p("a -chủ nhật tuần sau").dueAt).toEqual(new Date(2026, 11, 13, 6, 0));
    expect(p("a -thứ 4 tuần sau -chiều").clean).toBe("a");
    expect(p("a -thứ 4 tuần sau -chiều").dueAt).toEqual(new Date(2026, 11, 9, 18, 0));
  });
  it("cuối tuần = thứ bảy (đang cuối tuần thì hôm nay); tháng sau", () => {
    expect(p("a -cuối tuần").dueAt).toEqual(new Date(2026, 11, 5, 6, 0));
    expect(parseInput("a -cuối tuần", new Date(2026, 11, 2, 10, 0)).dueAt).toEqual(new Date(2026, 11, 5, 6, 0)); // thứ tư
    expect(p("a -tháng sau").dueAt).toEqual(new Date(2027, 0, 5, 6, 0));
    expect(parseInput("a -tháng sau", new Date(2026, 0, 31, 10, 0)).dueAt).toEqual(new Date(2026, 1, 28, 6, 0));
    expect(p("a -sáng tuần sau").dueAt).toEqual(new Date(2026, 11, 12, 6, 0));
    expect(p("a -tối cuối tuần").dueAt).toEqual(new Date(2026, 11, 5, 19, 0));
  });
  it("không có dấu - thì không nhận", () => {
    expect(p("họp tuần sau").dueAt).toBeNull();
    expect(p("họp cuối tuần").dueAt).toBeNull();
  });
});

describe("ghi chú, hoãn, nhắc trước, hôm nay", () => {
  const NOW = new Date(2026, 11, 5, 9, 0);
  it("tách ghi chú sau //, không đụng link và không nhận mã trong ghi chú", () => {
    const p = parseInput("Gọi anh Nam -gq // số 0909 -mai http://x.vn", NOW);
    expect(p.clean).toBe("Gọi anh Nam");
    expect(p.quadrant).toBe(1);
    expect(p.dueAt).toBeNull();
    expect(p.note).toBe("số 0909 -mai http://x.vn");
    expect(parseInput("xem http://a.vn", NOW).note).toBe("");
  });
  it("ghi chú được lưu, sửa lại và tìm thấy", () => {
    const s = new Store();
    const t = s.addFromText("Mua sữa // loại ít đường")!;
    expect(t.note).toBe("loại ít đường");
    expect(s.rawText(t)).toContain("// loại ít đường");
    expect(filterRows(s.rows(), "it duong").length).toBe(1);
  });
  it("hoãn 10 phút / sang mai", () => {
    const s = new Store();
    const t = s.addFromText("A -8h -mai")!;
    t.isNotified = true;
    s.snooze(t, 10, NOW);
    expect(t.dueAt).toBe(toLocalIso(new Date(2026, 11, 5, 9, 10)));
    expect(t.isNotified).toBe(false);
    s.snooze(t, "tomorrow", NOW);
    expect(fromLocalIso(t.dueAt!).getDate()).toBe(6);
    expect(fromLocalIso(t.dueAt!).getHours()).toBe(9);
  });
  it("nhắc trước giờ hẹn đúng một lần", () => {
    const s = new Store();
    const t = s.addFromText("B")!;
    s.setDue(t, new Date(2026, 11, 5, 9, 8));
    expect(s.preDueTasks(NOW)).toHaveLength(0); // tắt
    s.updateSettings({ remindBefore: 10 });
    expect(s.preDueTasks(NOW)).toHaveLength(1);
    s.markPreNotified(t);
    expect(s.preDueTasks(NOW)).toHaveLength(0);
    s.setDue(t, new Date(2026, 11, 5, 9, 9)); // đổi giờ -> nhắc lại được
    expect(s.preDueTasks(NOW)).toHaveLength(1);
  });
  it("lọc hôm nay: quá hạn + hôm nay, bỏ việc đã xong và việc ngày mai", () => {
    const s = new Store();
    const a = s.addFromText("quá hạn")!; s.setDue(a, new Date(2026, 11, 3, 8, 0));
    const b = s.addFromText("tối nay")!; s.setDue(b, new Date(2026, 11, 5, 21, 0));
    const c = s.addFromText("mai")!; s.setDue(c, new Date(2026, 11, 6, 8, 0));
    s.addFromText("không hẹn");
    const d = s.addFromText("xong rồi")!; s.setDue(d, new Date(2026, 11, 5, 7, 0)); s.toggleDone(d);
    expect(filterToday(s.rows(), NOW).map((r) => r.task.content).sort()).toEqual(["quá hạn", "tối nay"]);
    expect(s.overdueTasks(NOW).map((t) => t.content)).toEqual(["quá hạn"]);
  });
});

describe("mã tiếng Anh", () => {
  const NOW = new Date(2026, 11, 5, 9, 0); // thứ bảy 05/12/2026
  const d = (s: string) => parseInput(s, NOW);
  it("ưu tiên, hôm nay/mai, giờ am/pm", () => {
    const a = d("Call -p1 -tomorrow -3pm");
    expect(a.clean).toBe("Call");
    expect(a.quadrant).toBe(1);
    expect(a.dueAt).toEqual(new Date(2026, 11, 6, 15, 0));
    expect(d("x -9:30am -today").dueAt).toEqual(new Date(2026, 11, 5, 9, 30));
    expect(d("x -12am -today").dueAt).toEqual(new Date(2026, 11, 5, 0, 0));
  });
  it("thứ, tuần sau, cuối tuần, buổi", () => {
    expect(d("x -mon").dueAt).toEqual(new Date(2026, 11, 7, 6, 0));
    expect(d("x -monday next week").dueAt).toEqual(new Date(2026, 11, 7, 6, 0));
    expect(d("x -next week").dueAt).toEqual(new Date(2026, 11, 12, 6, 0));
    expect(d("x -next month").dueAt).toEqual(new Date(2027, 0, 5, 6, 0));
    expect(d("x -evening -tomorrow").dueAt).toEqual(new Date(2026, 11, 6, 19, 0));
  });
  it("lặp lại", () => {
    expect(d("x -daily").repeat).toEqual({ unit: "day", interval: 1 });
    expect(d("x -every 2 weeks").repeat).toEqual({ unit: "week", interval: 2 });
    expect(d("x -every fri").repeat).toEqual({ unit: "week", interval: 1, weekday: 5 });
    expect(d("x -every fri").clean).toBe("x");
  });
});

describe("ghim và ngôn ngữ", () => {
  it("việc lẻ ghim lên trên cả group; việc trong group chỉ lên đầu group", () => {
    const s = new Store();
    const a = s.addFromText("A")!, b = s.addFromText("B")!, c = s.addFromText("C")!, d = s.addFromText("D")!;
    const g = s.createGroup(a)!;
    s.moveToGroup(b, g);
    s.moveToGroup(c, g); // group: A,B,C (A..C theo A–Z)
    s.togglePin(c);
    expect(names(s)).toEqual([g.content, "C", "A", "B", "D"]);
    s.togglePin(d);
    expect(names(s)[0]).toBe("D"); // việc lẻ ghim: trên cùng
    s.togglePin(d);
    expect(names(s)[0]).toBe(g.content);
  });
  it("tick xong thì bỏ qua ghim (xuống dưới như việc đã xong)", () => {
    const s = new Store();
    const a = s.addFromText("A")!, b = s.addFromText("B")!;
    s.togglePin(b); s.toggleDone(b);
    expect(names(s)).toEqual(["A", "B"]);
  });
  it("tiếng Anh: nhãn lặp và rawText parse lại được", async () => {
    const { setLang } = await import("../src/i18n");
    const { repeatLabel } = await import("../src/core/recur");
    setLang("en");
    try {
      expect(repeatLabel({ unit: "week", interval: 1, weekday: 1 })).toBe("every mon");
      expect(repeatLabel({ unit: "day", interval: 3 })).toBe("every 3 days");
      const s = new Store();
      const t = s.addFromText("x -every 2 weeks -9am -tomorrow")!;
      const t2 = s.addFromText(s.rawText(t))!;
      expect(t2.repeat).toEqual({ unit: "week", interval: 2 });
      expect(t2.dueAt).toBe(t.dueAt);
    } finally { setLang("vi"); }
  });
});
