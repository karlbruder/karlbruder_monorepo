"""Translate known failures into HTTP responses without defining domain rules."""

import logging

from fastapi import FastAPI, Request
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, PlainTextResponse

from app.auth.exceptions import (
    AccountEmailReadError,
    AdminAccessRequiredException,
    AuthenticationError,
    AuthenticationUnavailableException,
    InvalidCredentialsException,
)
from app.auth.supabase.exceptions import (
    SupabaseAccountNotFoundError,
    SupabaseAdminUnavailableError,
)
from app.core.files import FileStorageError
from app.karlmart.catalog.exceptions import (
    CatalogError,
    ProductAlreadyActiveError,
    ProductInactiveError,
    ProductNotFoundError,
)
from app.messaging.exceptions import (
    MessageConflictError,
    MessageError,
    MessageNotFoundError,
    MessageRejectedError,
    MessagingFileError,
    MessagingFileInvalidError,
    MessagingFileNotFoundError,
    MessagingFileTooLargeError,
    MessagingFileTypeError,
)
from app.tournaments.brackets.exceptions import (
    BracketError,
    BracketInputError,
    PairingAuthorizationRequired,
)
from app.tournaments.exceptions import (
    CombinedFieldRuleError,
    RegistrationConflictError,
    RegistrationDocumentInvalidError,
    RegistrationDocumentTooLargeError,
    RegistrationDocumentTypeNotAllowedError,
    RegistrationInvalidError,
    RegistrationResourceNotFoundError,
    TournamentError,
    TournamentFinishedError,
)
from app.tournaments.registrations.exceptions import (
    ParentalConsentFormNotAllowedError,
    ParentalConsentFormRequiredError,
)

logger = logging.getLogger(__name__)

_ERROR_STATUS = {
    MessageRejectedError: 422,
    ParentalConsentFormRequiredError: 422,
    ParentalConsentFormNotAllowedError: 422,
    MessageConflictError: 409,
    MessageNotFoundError: 404,
    MessagingFileNotFoundError: 404,
    MessagingFileTooLargeError: 413,
    MessagingFileTypeError: 415,
    MessagingFileInvalidError: 422,
    ProductNotFoundError: 404,
    ProductInactiveError: 409,
    ProductAlreadyActiveError: 409,
    SupabaseAccountNotFoundError: 404,
    SupabaseAdminUnavailableError: 503,
    InvalidCredentialsException: 401,
    AuthenticationUnavailableException: 503,
    AdminAccessRequiredException: 403,
    RegistrationInvalidError: 422,
    RegistrationResourceNotFoundError: 404,
    RegistrationConflictError: 409,
    TournamentFinishedError: 409,
    RegistrationDocumentInvalidError: 422,
    CombinedFieldRuleError: 422,
    RegistrationDocumentTooLargeError: 413,
    RegistrationDocumentTypeNotAllowedError: 415,
}


def register_api_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(500)
    async def handle_unexpected_error(request: Request, _error: Exception):
        # FastAPI produces this response outside the request logging middleware.
        request_id = getattr(request.state, "request_id", None)
        headers = {"X-Request-ID": request_id} if request_id else None
        return PlainTextResponse(
            "Internal Server Error", status_code=500, headers=headers
        )

    @app.exception_handler(AuthenticationError)
    @app.exception_handler(CatalogError)
    @app.exception_handler(MessageError)
    @app.exception_handler(MessagingFileError)
    @app.exception_handler(TournamentError)
    def handle_domain_error(
        _request: Request, error: AuthenticationError | TournamentError | CatalogError | MessageError | MessagingFileError
    ) -> JSONResponse:
        headers = (
            {"WWW-Authenticate": "Bearer"}
            if isinstance(error, InvalidCredentialsException)
            else None
        )
        content = {"detail": str(error)}
        if isinstance(error, TournamentFinishedError):
            content["code"] = "TOURNAMENT_FINISHED"
        return JSONResponse(
            status_code=_ERROR_STATUS[type(error)],
            content=content,
            headers=headers,
        )

    @app.exception_handler(RequestValidationError)
    async def handle_request_validation_error(
        request: Request, error: RequestValidationError
    ) -> JSONResponse:
        response = await request_validation_exception_handler(request, error)
        # 400 when the request cannot be read, 422 when the body's content is wrong.
        if any(
            item["type"] == "json_invalid" or item["loc"][0] != "body"
            for item in error.errors()
        ):
            response.status_code = 400
        return response

    @app.exception_handler(BracketError)
    def handle_bracket_error(_request: Request, error: BracketError) -> JSONResponse:
        detail = (
            {"code": "PAIRING_AUTHORIZATION_REQUIRED", "message": "Pairing authorization required"}
            if isinstance(error, PairingAuthorizationRequired)
            else str(error)
        )
        status_code = 422 if isinstance(error, BracketInputError) else 409
        return JSONResponse(status_code=status_code, content={"detail": detail})

    @app.exception_handler(AccountEmailReadError)
    def handle_account_email_error(
        _request: Request, _error: AccountEmailReadError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=503, content={"detail": "Account emails unavailable"}
        )

    @app.exception_handler(FileStorageError)
    def handle_file_storage_error(
        _request: Request, error: FileStorageError
    ) -> JSONResponse:
        logger.error("File storage request failed", exc_info=error)
        return JSONResponse(
            status_code=503, content={"detail": "File storage unavailable"}
        )
