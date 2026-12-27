// The network checks that come with pressing Play: the description of the account's
// skin server. It is started together with the install and the launch waits for it only
// at the point where it needs it. Nothing is written to disk here.
use super::launch_guard::spawn_in_launch;
use crate::engine::*;
use serde_json::Value;
use std::future::Future;

/// A task that belongs to the launch. If the launch ends before its answer is read (an error,
/// a cancel), the task is stopped with it.
pub(crate) struct Job<T> {
    handle: Option<tokio::task::JoinHandle<T>>,
}

impl<T: Send + 'static> Job<T> {
    fn spawn<F: Future<Output = T> + Send + 'static>(fut: F) -> Job<T> {
        Job {
            handle: Some(spawn_in_launch(fut)),
        }
    }

    fn finished(&self) -> bool {
        self.handle.as_ref().is_none_or(|h| h.is_finished())
    }

    /// Resolves when the task is done. Safe to drop from a `select!` and call again.
    async fn done(&mut self) -> Option<T> {
        let h = self.handle.as_mut()?;
        let out = h.await;
        self.handle = None;
        out.ok()
    }

    /// The answer, or None if the task died. Waiting time that is real (the task was not done
    /// yet) is charged to the `net` stage of the launch.
    pub(crate) async fn answer(mut self) -> Option<T> {
        if self.finished() {
            self.done().await
        } else {
            super::launch_perf::detour("net", self.done()).await
        }
    }
}

impl<T> Drop for Job<T> {
    fn drop(&mut self) {
        if let Some(h) = &self.handle {
            h.abort();
        }
    }
}

/// What the page's skin server and the agent for it came to.
pub(crate) enum Ygg {
    Ready(GameAgent, Value),
    /// The agent is in place, the server did not describe itself.
    NoReply(String),
    /// The agent jar could not be put in place.
    NoAgent(String),
}

pub(crate) async fn prepare_skin_server(url: String) -> Ygg {
    match ensure_authlib_injector()
        .await
        .and_then(|jar| agent_for_game(&jar))
    {
        // One GET to the skin server for its description (cached, see authlib.rs). The
        // password and the account token are not sent there.
        Ok(agent) => match yggdrasil_meta(&url).await {
            Ok(meta) => Ygg::Ready(agent, meta),
            Err(e) => Ygg::NoReply(e),
        },
        Err(e) => Ygg::NoAgent(e),
    }
}

/// Which checks a launch starts up front. Plain data, so the plan can be tested on its own.
#[derive(Debug, PartialEq, Eq, Default, Clone)]
pub(crate) struct Plan {
    /// Address of the skin server to describe.
    pub skin_server: Option<String>,
}

/// A launch only describes a real Yggdrasil skin server if the account has one.
pub(crate) fn plan(yggdrasil: &str) -> Plan {
    Plan {
        skin_server: (!yggdrasil.is_empty()).then(|| yggdrasil.to_string()),
    }
}

pub(crate) struct Preflight {
    skin: Option<Job<Ygg>>,
    /// What was started, for the plan of the launch.
    pub(crate) planned: Plan,
}

/// The skin server's job and the address it was started for.
pub(crate) type SkinJob = (String, Job<Ygg>);

impl Preflight {
    /// `yggdrasil`: the skin server of the account as far as it is known now.
    pub(crate) fn start(yggdrasil: &str) -> Preflight {
        let planned = plan(yggdrasil);
        Preflight {
            skin: planned
                .skin_server
                .as_ref()
                // Ely.by prefers a version-specific library after classpath merge.
                .filter(|url| url.as_str() != ELY_SERVER)
                .map(|url| Job::spawn(prepare_skin_server(url.clone()))),
            planned,
        }
    }

    /// The skin server's description, with the address it was asked of.
    pub(crate) fn take_skin(&mut self) -> Option<SkinJob> {
        let url = self.planned.skin_server.clone()?;
        self.skin.take().map(|job| (url, job))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Arc;
    use std::time::Duration;

    /// Only an explicitly configured third-party
    /// Yggdrasil skin server survives in the plan.
    #[test]
    fn the_plan_starts_only_a_real_skin_server() {
        assert_eq!(
            plan(""),
            Plan::default(),
            "a plain build with no account has nothing to check"
        );
        let url = "https://yggdrasil.example.org/api/v2/yggdrasil";
        assert_eq!(
            plan(url),
            Plan {
                skin_server: Some(url.into())
            },
            "a third-party yggdrasil account keeps its skin server"
        );
    }

    #[tokio::test]
    async fn a_job_dropped_with_the_launch_is_stopped() {
        let ran_on = Arc::new(AtomicBool::new(false));
        let flag = ran_on.clone();
        let job = Job::spawn(async move {
            tokio::time::sleep(Duration::from_millis(300)).await;
            flag.store(true, Ordering::Relaxed);
        });
        drop(job);
        tokio::time::sleep(Duration::from_millis(500)).await;
        assert!(
            !ran_on.load(Ordering::Relaxed),
            "a check nobody will read does not keep running"
        );
    }
}
