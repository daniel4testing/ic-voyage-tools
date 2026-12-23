// Presses a button in an app by its words, the way a screen reader does: ax <pid> press "Next"; ax <pid> text
import ApplicationServices
import Foundation
let pid = pid_t(CommandLine.arguments[1])!, what = CommandLine.arguments[2]
let want = CommandLine.arguments.count > 3 ? CommandLine.arguments[3] : ""
func get(_ e: AXUIElement, _ a: String) -> AnyObject? { var v: AnyObject?; AXUIElementCopyAttributeValue(e, a as CFString, &v); return v }
func words(_ e: AXUIElement) -> String { ["AXTitle", "AXDescription", "AXValue"].compactMap { get(e, $0) as? String }.joined(separator: " ") }
var seen = 0, said: [String] = [], hit: AXUIElement?
func inner(_ e: AXUIElement) -> String { let own = words(e); return own.isEmpty ? ((get(e, "AXChildren") as? [AXUIElement]) ?? []).map(inner).joined(separator: " ") : own }
func walk(_ e: AXUIElement) {
  seen += 1; if seen > 6000 || hit != nil { return }
  let role = get(e, "AXRole") as? String ?? ""
  if role == "AXStaticText" { said.append(words(e)) }
  if ["AXButton", "AXRadioButton", "AXTab", "AXCheckBox", "AXDisclosureTriangle"].contains(role) {
    let t = inner(e); if what == "press" && t.contains(want) { hit = e; return }
    said.append("[\(t)]")
  }
  for c in (get(e, "AXChildren") as? [AXUIElement]) ?? [] { walk(c) }
}
let app = AXUIElementCreateApplication(pid)
AXUIElementSetAttributeValue(app, "AXEnhancedUserInterface" as CFString, true as CFTypeRef)
for w in (get(app, "AXWindows") as? [AXUIElement]) ?? [] { walk(w) }
if what == "press" { if let h = hit { print("press \(want):", AXUIElementPerformAction(h, "AXPress" as CFString).rawValue) } else { print("press \(want): NOT FOUND in", said.joined(separator: " | ").prefix(1500)) } }
else { print(said.joined(separator: " | ")) }
