from ._imports import *
from sqlalchemy import text


def clean(value:str|None, label:str, limit:int, required:bool=False, upper:bool=True) -> str|None:
    """ Trimmed, in capitals like the rest of the contacts, and within the column's length. """
    value = (value or "").strip()
    value = value.upper() if upper else value
    if required and not value:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"{label} is required")
    if len(value) > limit:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"{label} must be at most {limit} characters")
    return value or None


def clean_phone(value:str|None) -> str|None:
    """ Stored as 11 digits with the country code, e.g. 19195551234. """
    digits = "".join(c for c in (value or "") if c.isdigit())
    if not digits:
        return None
    if len(digits) == 10:
        digits = "1" + digits
    if len(digits) != 11:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Phone must be 10 digits, or 11 with the country code")
    return digits


@app.post("/contact", status_code=201, response_model=Contact)
def create_contact(body:ContactBody, current_user:Users=Depends(get_current_user)):
    """ Every contact is also a payee, so both rows go in together. """
    email = clean(body.Email, "Email", 320, upper=False)
    if email and "@" not in email:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That email address is missing an @")

    parameters = {
        "idUsers": current_user.idUsers,
        "idContact": uuid4(),
        "FirstName": clean(body.FirstName, "First name", 100, required=True),
        "LastName": clean(body.LastName, "Last name", 100, required=True),
        "Email": email,
        "Phone": clean_phone(body.Phone),
        "Address": clean(body.Address, "Address", 1000),
        "Relationship": clean(body.Relationship, "Relationship", 200),
    }
    with get_connection("ldr") as conn:
        conn.execute(text("""
            INSERT INTO [usr].[Contact] ([idUsers], [idContact], [FirstName], [LastName], [Email], [Phone], [Address], [Relationship])
            VALUES (:idUsers, :idContact, :FirstName, :LastName, :Email, :Phone, :Address, :Relationship)
        """), parameters)
        conn.execute(text("""
            INSERT INTO [usr].[Payee] ([idUsers], [idPayee], [PayeeType])
            VALUES (:idUsers, :idContact, 'CONTACT')
        """), parameters)
        row = conn.execute(text("""
            SELECT * FROM [usr].[Contact] WHERE [idUsers] = :idUsers AND [idContact] = :idContact
        """), parameters).mappings().first()

    return Contact(**row)
