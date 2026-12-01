mod demo;
mod model;
mod register;

pub use model::*;
pub use register::Register;

#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("{0}")]
    Rule(String),
    #[error("Database operation failed.")]
    Database(#[from] rusqlite::Error),
    #[error("The register data could not be read.")]
    Data(#[from] serde_json::Error),
    #[error("File operation failed.")]
    File(#[from] std::io::Error),
}

impl Error {
    pub(crate) fn rule(message: impl Into<String>) -> Self {
        Self::Rule(message.into())
    }
}

pub type Result<T> = std::result::Result<T, Error>;
