import StoreKitTest
import XCTest
@testable import MagusValley

/// The shop against Xcode's own play App Store: nothing real is ever bought here.
@MainActor
final class ShopTests: XCTestCase {
    private var store: SKTestSession!
    private var defaults: UserDefaults!

    override func setUp() async throws {
        store = try SKTestSession(configurationFileNamed: "Shop")
        store.resetToDefaultState()
        store.disableDialogs = true
        store.clearTransactions()
        defaults = UserDefaults(suiteName: "shop-tests")
        defaults.removePersistentDomain(forName: "shop-tests")
    }

    private func wait(_ seconds: Double = 12, for truth: () -> Bool) async -> Bool {
        let end = Date().addingTimeInterval(seconds)
        while Date() < end { if truth() { return true }; try? await Task.sleep(for: .milliseconds(100)) }
        return truth()
    }

    func testPriceIsWhatTheStoreSays() async {
        let shop = Shop(defaults: defaults)
        let product = await shop.fetch()
        XCTAssertEqual(product?.id, Shop.premiumID)
        XCTAssertEqual(product?.type, .nonConsumable)
        XCTAssertEqual(shop.price, "$2.99")
    }

    func testBuyingGivesPremiumAndIsRemembered() async {
        let shop = Shop(defaults: defaults)
        await shop.buy(over: nil)
        XCTAssertTrue(shop.premium, shop.word)
        XCTAssertEqual(shop.state, .idle)
        XCTAssertTrue(Shop(defaults: defaults).premium, "known at the next start before the store has answered")
    }

    func testNobodyPaysTwice() async {
        let shop = Shop(defaults: defaults)
        await shop.buy(over: nil)
        await shop.buy(over: nil)
        let other = Shop(defaults: UserDefaults(suiteName: "shop-tests-2")!)
        await other.buy(over: nil)
        XCTAssertTrue(other.premium)
        XCTAssertEqual(store.allTransactions().count, 1)
    }

    func testRestoreFindsAnEarlierPurchase() async throws {
        try await store.buyProduct(identifier: Shop.premiumID)
        let shop = Shop(defaults: defaults)
        XCTAssertFalse(shop.premium)
        await shop.restore()
        XCTAssertTrue(shop.premium, shop.word)
    }

    func testRestoreWithNothingToRestore() async {
        let shop = Shop(defaults: defaults)
        await shop.restore()
        XCTAssertFalse(shop.premium)
        XCTAssertFalse(shop.word.isEmpty)
    }

    func testARefundTakesPremiumBack() async throws {
        let shop = Shop(defaults: defaults)
        shop.start()
        await shop.buy(over: nil)
        XCTAssertTrue(shop.premium)
        let bought = try XCTUnwrap(store.allTransactions().first)
        try store.refundTransaction(identifier: bought.identifier)
        let gone = await wait { !shop.premium }
        XCTAssertTrue(gone)
    }

    func testAskToBuyWaitsAndThenArrives() async throws {
        store.askToBuyEnabled = true
        let shop = Shop(defaults: defaults)
        shop.start()
        await shop.buy(over: nil)
        XCTAssertFalse(shop.premium)
        XCTAssertEqual(shop.state, .pending)
        let waiting = try XCTUnwrap(store.allTransactions().first)
        try store.approveAskToBuyTransaction(identifier: waiting.identifier)
        let came = await wait { shop.premium }
        XCTAssertTrue(came)
        XCTAssertEqual(shop.state, .idle)
    }

    func testAFailedPurchaseGivesNothingAndSaysSo() async throws {
        try await store.setSimulatedError(.generic(.networkError(URLError(.notConnectedToInternet))), forAPI: .purchase)
        let shop = Shop(defaults: defaults)
        await shop.buy(over: nil)
        XCTAssertFalse(shop.premium)
        XCTAssertEqual(shop.state, .idle)
        XCTAssertFalse(shop.word.isEmpty)
    }

    func testNoStoreToReach() async throws {
        try await store.setSimulatedError(.generic(.networkError(URLError(.notConnectedToInternet))), forAPI: .loadProducts)
        let shop = Shop(defaults: defaults)
        await shop.buy(over: nil)
        XCTAssertFalse(shop.premium)
        XCTAssertEqual(shop.state, .idle)
        XCTAssertFalse(shop.word.isEmpty)
    }

    func testARevivalThatWasEarnedIsKeptUntilItIsUsed() {
        let ads = Ads(defaults: defaults)
        XCTAssertNil(ads.earned)
        defaults.set("run-1", forKey: "earned")
        ads.spend("run-2")
        XCTAssertEqual(ads.earned, "run-1")
        ads.spend("run-1")
        XCTAssertNil(ads.earned)
    }
}

/// Google's own test ad, over the real network.
@MainActor
final class AdTests: XCTestCase {
    func testATestAdGetsReady() async {
        XCTAssertTrue(Ads.unit.hasPrefix("ca-app-pub-3940256099942544/"), "only Google's test unit belongs in the repository")
        let ads = Ads(defaults: UserDefaults(suiteName: "ad-tests")!)
        var states: [String] = []
        ads.onState = { states.append($0) }
        ads.ready()
        for _ in 0..<300 where states.last != "ready" && states.last != "none" { try? await Task.sleep(for: .milliseconds(100)) }
        XCTAssertEqual(states.last, "ready", "\(states)")
    }

    func testPremiumNeverAsksForAnAd() async {
        let ads = Ads(defaults: UserDefaults(suiteName: "ad-tests")!)
        ads.allowed = { false }
        var said = 0
        ads.onState = { _ in said += 1 }
        var end = ""
        ads.onEnd = { end = $1 }
        ads.ready()
        ads.show("run", over: UIViewController())
        try? await Task.sleep(for: .seconds(1))
        XCTAssertEqual(said, 0)
        XCTAssertEqual(end, "failed")
    }
}
