cask "church-hub" do
  arch arm: "arm64", intel: "x64"

  version "0.1.102"
  sha256 arm:   "393df5ce15922e26f1995af79ac69a133611b7000c0760e1873e596c97adc1d7",
         intel: "c515a4b29c0468b7e1c45be80261609c8bb3cd7d912bd50e890232ef3208b579"

  url "https://hub.radiocrestin.ro/cdn/releases/v#{version}/church-hub-macos-#{arch}-v-#{version}.dmg"
  name "Church Hub"
  desc "Song, Bible and livestream presentation for church services"
  homepage "https://hub.radiocrestin.ro/"

  livecheck do
    url "https://hub.radiocrestin.ro/cdn/releases/latest.json"
    strategy :json do |json|
      json["version"]
    end
  end

  auto_updates true
  depends_on macos: :ventura

  app "Church Hub.app"

  zap launchctl: "church-hub",
      trash:     [
        "~/Library/Application Support/church-hub",
        "~/Library/Application Support/com.church-hub",
        "~/Library/Caches/com.church-hub",
        "~/Library/HTTPStorages/com.church-hub",
        "~/Library/HTTPStorages/com.church-hub.binarycookies",
        "~/Library/LaunchAgents/church-hub.plist",
        "~/Library/Preferences/com.church-hub.plist",
        "~/Library/Saved Application State/com.church-hub.savedState",
        "~/Library/WebKit/com.church-hub",
      ]
end
