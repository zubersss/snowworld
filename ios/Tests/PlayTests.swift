import XCTest

/// Opens the game as a player would, on a real (or simulated) iPhone, and keeps pictures of what is seen.
final class PlayTests: XCTestCase {
    private var app: XCUIApplication!

    override func setUp() {
        continueAfterFailure = true
        XCUIDevice.shared.orientation = .landscapeLeft
        app = XCUIApplication()
    }

    private func picture(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }

    func testOpens() {
        app.launch()
        for i in 0..<8 {
            sleep(20)
            picture("open-\(i)")
            if i == 5 { app.coordinate(withNormalizedOffset: CGVector(dx: 0.13, dy: 0.7)).tap() }
        }
        XCTAssertEqual(app.state, .runningForeground)
    }
}
