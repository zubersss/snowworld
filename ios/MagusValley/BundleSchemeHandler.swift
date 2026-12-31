import Foundation
import WebKit

/// Serves the game's own files out of the app, at magus://valley/. Nothing here ever reaches the network.
final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "magus"
    static let start = URL(string: "magus://valley/index.html")!

    private let root: URL
    private let queue = DispatchQueue(label: "valley.files", qos: .userInitiated, attributes: .concurrent)
    /// Tasks WebKit still waits for. Touched on the main thread only: answering a stopped task raises an exception.
    private var open = Set<ObjectIdentifier>()

    init(root: URL) { self.root = root.standardizedFileURL }

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        let id = ObjectIdentifier(task)
        open.insert(id)
        guard let url = task.request.url, let file = file(for: url) else { return finish(task, id, status: 404, type: "text/plain", data: Data()) }
        queue.async { [weak self] in
            // Mapped, so a large file never has to fit into the app's memory a second time.
            let data = try? Data(contentsOf: file, options: .mappedIfSafe)
            DispatchQueue.main.async {
                self?.finish(task, id, status: data == nil ? 404 : 200, type: Self.type(of: file.pathExtension), data: data ?? Data())
            }
        }
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) { open.remove(ObjectIdentifier(task)) }

    private func finish(_ task: any WKURLSchemeTask, _ id: ObjectIdentifier, status: Int, type: String, data: Data) {
        guard open.remove(id) != nil, let url = task.request.url else { return }
        let head = ["Content-Type": type, "Content-Length": String(data.count), "Cache-Control": "no-store", "Access-Control-Allow-Origin": "magus://valley"]
        guard let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: head) else { return }
        task.didReceive(response)
        if !data.isEmpty { task.didReceive(data) }
        task.didFinish()
    }

    /// The file a request means, or nil when it points outside the game's folder.
    func file(for url: URL) -> URL? {
        guard url.scheme == Self.scheme else { return nil }
        let path = url.path.isEmpty || url.path == "/" ? "/index.html" : url.path
        let file = root.appendingPathComponent(path).standardizedFileURL
        return file.path.hasPrefix(root.path + "/") ? file : nil
    }

    static func type(of ending: String) -> String {
        switch ending.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json"
        case "wasm": return "application/wasm"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "svg": return "image/svg+xml"
        case "woff2": return "font/woff2"
        case "flac": return "audio/flac"
        case "txt": return "text/plain; charset=utf-8"
        default: return "application/octet-stream"
        }
    }
}
