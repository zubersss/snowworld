import GoogleMobileAds
import UIKit
import UserMessagingPlatform

/// The one ad of this game: a rewarded one, and only when the player presses the button for it after a fall.
/// Before that nothing of Google's is started or asked. A player with Premium never comes here at all.
@MainActor
final class Ads: NSObject {
    /// How an ad ended, as the game is told.
    enum End: String { case earned, left, none, offline, failed, declined }

    /// Google's own test unit, unless the release build brings the real one (see docs/release/ADS.md).
    static let unit = Bundle.main.object(forInfoDictionaryKey: "ValleyRewardedUnit") as? String ?? "ca-app-pub-3940256099942544/1712485313"

    /// State of the ad that is being got ready: none, loading, ready.
    var onState: ((String) -> Void)?
    /// begun, or how it ended, for the run with this token. An end comes once for every showing.
    var onEnd: ((_ token: String, _ state: String) -> Void)?
    var allowed: () -> Bool = { true }

    private let defaults: UserDefaults
    private var started = false
    private var ad: RewardedAd?
    private var born = Date.distantPast
    private var loading: Task<Result<RewardedAd, Error>, Never>?
    private var showing: (token: String, earned: Bool, open: Bool)?

    init(defaults: UserDefaults = .standard) { self.defaults = defaults }

    /// A revival that was earned but not yet used, because the phone closed the game in that very moment.
    var earned: String? { defaults.string(forKey: "earned") }
    func spend(_ token: String) { if earned == token { defaults.removeObject(forKey: "earned") } }

    // MARK: getting one ready

    /// Quietly, after a fall: only if no question about privacy is open. Never shows anything.
    func ready() {
        guard allowed(), showing == nil else { return }
        if fresh != nil { onState?("ready"); return }
        onState?("loading")
        Task {
            _ = await askAgain()
            guard ConsentInformation.shared.canRequestAds, case .success = await load() else { onState?("none"); return }
            onState?("ready")
        }
    }

    /// Google forgets an ad after an hour.
    private var fresh: RewardedAd? { Date().timeIntervalSince(born) < 3300 ? ad : nil }

    private func askAgain() async -> Error? {
        let question = RequestParameters()
        #if DEBUG
        if ProcessInfo.processInfo.environment["VALLEY_EEA"] != nil {
            let test = DebugSettings()
            test.geography = .EEA
            question.debugSettings = test
        }
        #endif
        do { try await ConsentInformation.shared.requestConsentInfoUpdate(with: question); return nil } catch { return error }
    }

    /// Ads that are not picked by who the player is: no advertising identifier (the game never asks to track), no place, no memory of him between ads.
    private func begin() async {
        guard !started else { return }
        started = true
        let rules = MobileAds.shared.requestConfiguration
        rules.publisherPrivacyPersonalizationState = .disabled
        rules.setPublisherFirstPartyIDEnabled(false)
        rules.coarseLocationCollectionEnabled = false
        rules.maxAdContentRating = .teen
        await MobileAds.shared.start()
    }

    private func load() async -> Result<RewardedAd, Error> {
        if let fresh { return .success(fresh) }
        if let loading { return await loading.value }
        let job = Task { () -> Result<RewardedAd, Error> in
            await begin()
            do {
                let ad = try await RewardedAd.load(with: Self.unit, request: Request())
                ad.fullScreenContentDelegate = self
                self.ad = ad
                self.born = Date()
                return .success(ad)
            } catch { return .failure(error) }
        }
        loading = job
        let result = await job.value
        loading = nil
        return result
    }

    // MARK: showing it

    func show(_ token: String, over controller: UIViewController) {
        guard allowed(), showing == nil else { onEnd?(token, End.failed.rawValue); return }
        showing = (token, false, false)
        Task {
            if fresh == nil {
                let trouble = await askAgain()
                guard waiting(token) else { return }
                if ConsentInformation.shared.consentStatus == .required {
                    // He may take his time to read it, so the game stops counting.
                    onEnd?(token, "begun")
                    try? await ConsentForm.loadAndPresentIfRequired(from: controller)
                }
                guard waiting(token) else { return }
                guard ConsentInformation.shared.canRequestAds else { return end(token, trouble.map(Self.offline) == true ? .offline : .declined) }
            }
            switch await load() {
            case .failure(let error):
                guard waiting(token) else { return }
                end(token, Self.offline(error) ? .offline : .none)
            case .success(let ad):
                // He may have changed his mind while it was on its way. Then it waits for the next time.
                guard waiting(token), UIApplication.shared.applicationState == .active else { if waiting(token) { end(token, .left) }; return }
                do { try ad.canPresent(from: controller) } catch { self.ad = nil; return end(token, .failed) }
                showing?.open = true
                self.ad = nil
                onEnd?(token, "begun")
                ad.present(from: controller) { [weak self] in
                    guard let self, self.showing?.token == token else { return }
                    self.showing?.earned = true
                    self.defaults.set(token, forKey: "earned")
                }
            }
        }
    }

    /// He does not want to wait. An ad that is already open closes by its own button.
    func stop(_ token: String) { if let showing, showing.token == token, !showing.open { self.showing = nil } }

    private func waiting(_ token: String) -> Bool { showing?.token == token }

    private func end(_ token: String, _ how: End) {
        guard waiting(token) else { return }
        showing = nil
        onEnd?(token, how.rawValue)
    }

    static func offline(_ error: Error) -> Bool {
        let error = error as NSError
        if error.domain == NSURLErrorDomain { return true }
        // 2 is GADErrorNetworkError, and UMPRequestErrorCode's network trouble is 2 as well
        return error.code == 2
    }

    // MARK: his choice about ads

    /// Google asks for a way back to the choice wherever the law asked for the choice in the first place.
    func choices(over controller: UIViewController) async -> String {
        _ = await askAgain()
        guard ConsentInformation.shared.privacyOptionsRequirementStatus == .required else { return "none" }
        do { try await ConsentForm.presentPrivacyOptionsForm(from: controller) } catch { return "failed" }
        ad = nil
        return "done"
    }
}

extension Ads: FullScreenContentDelegate {
    func adDidDismissFullScreenContent(_ ad: FullScreenPresentingAd) {
        guard let showing else { return }
        end(showing.token, showing.earned ? .earned : .left)
    }

    func ad(_ ad: FullScreenPresentingAd, didFailToPresentFullScreenContentWithError error: Error) {
        guard let showing else { return }
        end(showing.token, showing.earned ? .earned : .failed)
    }
}
