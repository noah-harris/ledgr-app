from pydantic import BaseModel


class OrganizationBody(BaseModel):
    OrganizationName: str
    Mcc: str | None = None


class ContactBody(BaseModel):
    FirstName: str
    LastName: str
    Email: str | None = None
    Phone: str | None = None
    Address: str | None = None
    Relationship: str | None = None
