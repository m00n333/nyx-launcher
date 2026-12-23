// List of account login modules: Microsoft, Yggdrasil and session storage.
mod microsoft;
mod session;
mod store;

pub use microsoft::*;
pub use session::*;
pub use store::{load as accounts_book, replace as accounts_replace, Book as AccountBook};
