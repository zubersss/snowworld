import XCTest

/// Plays as a player would, on a simulated iPhone, with a thumb on the glass.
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

    private func button(_ start: String) -> XCUIElement {
        app.webViews.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", start)).firstMatch
    }

    /// He falls, watches Google's test ad to its end, closes it, and stands again. The game's picture is left out (blind), the rest is the real thing.
    func testRisingWithAnAd() {
        app.launchEnvironment["VALLEY_QUERY"] = "tiny=64&scale=.25&out=.5&skip&blind&fall"
        app.launch()
        let watch = button("Watch ad")
        XCTAssertTrue(watch.waitForExistence(timeout: 180), "the page after the fall")
        sleep(3)
        picture("1fallen")
        watch.tap()
        // The ad opens over the game. Its close button shows up when the reward is earned, and it differs from ad to ad.
        var closed = false
        for i in 0..<30 {
            sleep(4)
            if i == 3 { picture("2ad") }
            if button("Pause").exists { closed = true; break }
            guard i > 7 else { continue }
            if i == 9 { picture("3adlate") }
            let ways = app.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'close' OR label CONTAINS[c] 'dismiss' OR identifier CONTAINS[c] 'close'"))
            if i % 2 == 0, let way = (0..<min(4, ways.count)).map({ ways.element(boundBy: $0) }).first(where: { $0.isHittable }) { way.tap() }
            // Some ads draw their cross without a name: it is at the top right, behind the words "Reward granted".
            else { app.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.061)).tap() }
        }
        sleep(2)
        picture("4after")
        if !closed { print("SEEN", app.debugDescription.prefix(3000).replacingOccurrences(of: "\n", with: " | ")) }
        XCTAssertTrue(closed || button("Pause").exists, "he stands and the run goes on")
    }
}
