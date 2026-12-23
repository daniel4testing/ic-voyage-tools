// The ordinary windows on the screen, front to back.
import CoreGraphics
for w in CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as! [[String: Any]] where (w["kCGWindowLayer"] as? Int ?? 0) < 10 {
  let b = w["kCGWindowBounds"] as! [String: Double]
  print("  ", w["kCGWindowOwnerName"] ?? "?", "layer", w["kCGWindowLayer"] ?? "?", "x \(b["X"]!) y \(b["Y"]!) w \(b["Width"]!) h \(b["Height"]!)")
}
