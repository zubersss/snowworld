import StoreKit
import UIKit

/// Magus Valley Premium: bought once, kept for good. Apple's StoreKit is the only one who says whether it belongs to this Apple Account:
/// it is asked at every start, and again whenever something about a purchase changes, on this iPhone or on another one.
@MainActor
final class Shop {
    static let premiumID = Bundle.main.object(forInfoDictionaryKey: "ValleyPremiumProduct") as? String ?? "com.zubersss.magusvalley.premium"
    enum State: String { case idle, busy, pending }

    /// What StoreKit said last. Kept only so that the first picture of the game is right before StoreKit has answered; the answer always replaces it.
    private(set) var premium: Bool { didSet { defaults.set(premium, forKey: "premium") } }
    private(set) var price: String? { didSet { defaults.set(price, forKey: "price") } }
    private(set) var state = State.idle
    /// One line for the player, when something needs a word.
    private(set) var word = ""
    var onChange: (() -> Void)?

    private let defaults: UserDefaults
    private var product: Product?
    private var watcher: Task<Void, Never>?

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        premium = defaults.bool(forKey: "premium")
        price = defaults.string(forKey: "price")
    }

    deinit { watcher?.cancel() }

    /// Listens from the very start of the app: a purchase that a parent approves later, one made on another iPhone, one that broke off, and a refund all arrive here.
    func start() {
        guard watcher == nil else { return }
        watcher = Task { [weak self] in
            for await update in Transaction.updates {
                guard let self else { return }
                await self.take(update)
            }
        }
        Task { await refresh(); await fetch() }
    }

    /// Does Premium belong to this Apple Account now? Works without the internet too: StoreKit keeps its own signed copy on the iPhone.
    @discardableResult
    func refresh() async -> Bool {
        var has = false
        for await entitlement in Transaction.currentEntitlements {
            if case .verified(let transaction) = entitlement, transaction.productID == Self.premiumID, transaction.revocationDate == nil { has = true }
        }
        if has, state == .pending { state = .idle }
        premium = has
        onChange?()
        return has
    }

    /// The price as the App Store shows it in this country.
    @discardableResult
    func fetch() async -> Product? {
        if let product { return product }
        product = try? await Product.products(for: [Self.premiumID]).first
        if let product { price = product.displayPrice; onChange?() }
        return product
    }

    func buy(over controller: UIViewController?) async {
        guard state != .busy, !premium else { return }
        set(.busy)
        // Somebody who has it already, perhaps bought on another iPhone, must never pay twice.
        if await refresh() { return set(.idle) }
        guard let product = await fetch() else { return set(.idle, "The App Store can’t be reached right now. Please try again later.") }
        do {
            let result = if let controller { try await product.purchase(confirmIn: controller) } else { try await product.purchase() }
            switch result {
            case .success(let verification):
                await take(verification)
                set(.idle, premium ? "" : "The App Store could not confirm this purchase. You have not lost it: try Restore purchases.")
            case .pending: set(.pending)
            case .userCancelled: set(.idle)
            @unknown default: set(.idle)
            }
        } catch StoreKitError.networkError {
            set(.idle, "The App Store can’t be reached right now. Please try again later.")
        } catch StoreKitError.userCancelled {
            set(.idle)
        } catch StoreKitError.notAvailableInStorefront {
            set(.idle, "Premium is not offered in your country’s App Store.")
        } catch {
            set(.idle, "That did not work, and nothing was charged. Please try again.")
        }
    }

    /// Asks the App Store afresh. It may ask for the Apple Account, so it happens only when the player presses the button.
    func restore() async {
        guard state != .busy else { return }
        set(.busy)
        do {
            try await AppStore.sync()
            set(.idle, await refresh() ? "Premium is restored." : "There is no Premium to restore with this Apple Account.")
        } catch StoreKitError.userCancelled {
            set(.idle)
        } catch {
            set(.idle, await refresh() ? "Premium is restored." : "The App Store can’t be reached right now. Please try again later.")
        }
    }

    private func take(_ result: VerificationResult<Transaction>) async {
        // One whose signature does not hold is not finished and gives nothing.
        guard case .verified(let transaction) = result else { return }
        await refresh()
        await transaction.finish()
    }

    private func set(_ state: State, _ word: String = "") {
        self.state = state
        self.word = word
        onChange?()
    }
}
