// Direct-only routing. The fork talks to Modrinth, Mojang, the loaders and Java
// vendors directly; there is no launcher-operated mirror or proxy in between.

/// Marker `net_err` puts on transport failures (no connection, timeout, reset).
pub(crate) const NO_LINK: &str = "нет связи";

/// Addresses to try for one resource. Always the direct address itself.
pub(crate) async fn routes(url: &str) -> Vec<String> {
    vec![url.to_string()]
}

/// Direct → direct → direct is pointless, so this is exactly `routes`.
pub(crate) async fn routes_round_trip(url: &str) -> Vec<String> {
    routes(url).await
}

/// Kept for callers that used to demote a source to a mirror. Nothing is
/// mirrored, so a failed direct route is never abandoned for another address.
pub(crate) fn abandon_direct(_route: &str, _err: &str) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn every_route_is_the_direct_address() {
        for url in [
            "https://api.modrinth.com/v2/search?limit=20",
            "https://cdn.modrinth.com/data/AAA/versions/1/mod.jar",
            "https://launchermeta.mojang.com/mc/game/version_manifest_v2.json",
            "https://meta.fabricmc.net/v2/versions/loader/1.20.1",
            "https://api.adoptium.net/v3/info/available_releases",
        ] {
            assert_eq!(routes(url).await, vec![url.to_string()]);
            assert_eq!(routes_round_trip(url).await, vec![url.to_string()]);
        }
    }

    #[test]
    fn a_network_error_never_switches_to_another_host() {
        let err = format!("x: {} (operation timed out)", NO_LINK);
        assert!(!abandon_direct(
            "https://cdn.modrinth.com/data/AAA/versions/1/mod.jar",
            &err
        ));
    }
}
