import Foundation

/// The player's run, records and settings: one small JSON file in the app's own folder. It is written whole or not at all,
/// and the copy before the last one is kept, so a phone that dies in the middle of a write loses at most a few seconds.
final class SaveStore {
    private let file: URL
    private let spare: URL
    private let queue = DispatchQueue(label: "valley.save", qos: .userInitiated)
    private static let largest = 512 * 1024

    init(folder: URL? = nil) {
        let base = folder ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: base, withIntermediateDirectories: true)
        file = base.appendingPathComponent("valley.json")
        spare = base.appendingPathComponent("valley.previous.json")
    }

    /// What was kept, as JSON text. Falls back to the spare copy when the newest one can't be read.
    func read() -> String {
        for url in [file, spare] {
            if let data = try? Data(contentsOf: url), Self.isObject(data), let text = String(data: data, encoding: .utf8) { return text }
        }
        return "{}"
    }

    func write(_ text: String, done: (() -> Void)? = nil) {
        guard let data = text.data(using: .utf8), data.count <= Self.largest, Self.isObject(data) else { done?(); return }
        queue.async { [file, spare] in
            if let old = try? Data(contentsOf: file), Self.isObject(old) { try? old.write(to: spare, options: .atomic) }
            try? data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            if let done { DispatchQueue.main.async(execute: done) }
        }
    }

    /// Waits until everything handed over so far is on the disk.
    func flush() { queue.sync {} }

    private static func isObject(_ data: Data) -> Bool { (try? JSONSerialization.jsonObject(with: data)) is [String: Any] }
}
