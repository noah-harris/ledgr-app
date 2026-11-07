from datetime import date
from uuid import UUID
from pydantic import BaseModel


class AccountBody(BaseModel):
    idAccountSubType: UUID
    idOrganization: UUID
    idCurrency: UUID
    idImage: UUID | None = None
    AccountName: str
    StartDate: date
    LoginPage: str | None = None
