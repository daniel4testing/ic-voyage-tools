import AppKit
import ApplicationServices
let out = CommandLine.arguments[1]
var lines: [String] = []
func say(_ s: String) { lines.append(s); try? lines.joined(separator: "\n").write(toFile: out, atomically: true, encoding: .utf8) }
let app = NSApplication.shared
app.setActivationPolicy(.regular)
say("macOS \(ProcessInfo.processInfo.operatingSystemVersionString)")
say("AX trusted: \(AXIsProcessTrusted())  post events: \(CGPreflightPostEventAccess())  screen capture: \(CGPreflightScreenCaptureAccess())")
func windows() -> [[String: Any]] { (CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]]) ?? [] }
func game() -> [String: Any]? { windows().first { (($0[kCGWindowOwnerName as String] as? String) ?? "").lowercased().contains("java") || (($0[kCGWindowOwnerName as String] as? String) ?? "") == "StandIn" } }
for w in windows() where (w[kCGWindowLayer as String] as? Int) == 0 { say("window owner=\(w[kCGWindowOwnerName as String] ?? "?") title=\(w[kCGWindowName as String] ?? "(not given)") bounds=\((w[kCGWindowBounds as String] as? [String: Any]) ?? [:])") }
guard let g = game(), let pid = g[kCGWindowOwnerPID as String] as? pid_t, let num = g[kCGWindowNumber as String] as? Int else { say("no game window"); exit(0) }
let running = NSRunningApplication(processIdentifier: pid)
say("game app: bundle=\(running?.bundleIdentifier ?? "none") name=\(running?.localizedName ?? "?")")
say("idle seconds: \(CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: CGEventType(rawValue: ~0)!))")
// Accessibility: title and text field
let ax = AXUIElementCreateApplication(pid)
func attr(_ e: AXUIElement, _ n: String) -> (AXError, CFTypeRef?) { var v: CFTypeRef?; let r = AXUIElementCopyAttributeValue(e, n as CFString, &v); return (r, v) }
let ws = attr(ax, kAXWindowsAttribute)
say("AX windows: error=\(ws.0.rawValue)")
func walk(_ e: AXUIElement, _ depth: Int) -> AXUIElement? {
  let role = attr(e, kAXRoleAttribute).1 as? String ?? "?"
  if role == "AXTextField" { return e }
  if depth > 12 { return nil }
  for c in (attr(e, kAXChildrenAttribute).1 as? [AXUIElement]) ?? [] { if let f = walk(c, depth + 1) { return f } }
  return nil
}
var field: AXUIElement?
for w in (ws.1 as? [AXUIElement]) ?? [] { say("AX title: \(attr(w, kAXTitleAttribute).1 as? String ?? "none")"); field = field ?? walk(w, 0) }
say("AX text field found: \(field != nil)")
running?.activate(options: [])
Thread.sleep(forTimeInterval: 1)
say("front app is the game: \(NSWorkspace.shared.frontmostApplication?.processIdentifier == pid)")
func type(_ s: String, toPid: Bool) {
  for u in s.utf16 { for down in [true, false] { let e = CGEvent(keyboardEventSource: nil, virtualKey: 0, keyDown: down)!; var c = u; e.keyboardSetUnicodeString(stringLength: 1, unicodeString: &c); if toPid { e.postToPid(pid) } else { e.post(tap: .cghidEventTap) }; usleep(12000) } }
  for down in [true, false] { let e = CGEvent(keyboardEventSource: nil, virtualKey: 36, keyDown: down)!; if toPid { e.postToPid(pid) } else { e.post(tap: .cghidEventTap) } }
  Thread.sleep(forTimeInterval: 1)
}
type("/pay Tester 100", toPid: false)
type("/plank Topid-East", toPid: true)
if let f = field {
  say("AX set value: \(AXUIElementSetAttributeValue(f, kAXValueAttribute as CFString, "/vessel AX set" as CFString).rawValue)")
  say("AX value now: \(attr(f, kAXValueAttribute).1 as? String ?? "none")")
  var names: CFArray?; AXUIElementCopyActionNames(f, &names); say("AX actions: \((names as? [String]) ?? [])")
}
// Sitting just above the game, without always on top
let mine = NSWindow(contentRect: NSRect(x: 60, y: 200, width: 360, height: 500), styleMask: [.titled], backing: .buffered, defer: false)
mine.title = "Dock test"; mine.order(.above, relativeTo: num)
RunLoop.current.run(until: Date().addingTimeInterval(1))
let order = windows().filter { ($0[kCGWindowLayer as String] as? Int) == 0 }.map { "\($0[kCGWindowNumber as String] ?? 0)" }
say("order front to back: \(order) game=\(num) mine=\(mine.windowNumber)")
say("done")
