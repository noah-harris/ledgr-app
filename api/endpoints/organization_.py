from ._imports import *
from sqlalchemy import text

@app.get("/organization", status_code=200, response_model=OrganizationView)
@catch("Failed to get organization")
def get_organization(idOrganization:UUID, current_user:Users=Depends(get_current_user)):
    result = exec(
        statement="""
            SELECT *
            FROM [usr].[v_Organization]
            WHERE 1=1 
                AND [idUsers] = :idUsers
                AND [idOrganization] = :idOrganization
        """,
        database="ldr",
        parameters={
            "idUsers": current_user.idUsers,
            "idOrganization": idOrganization
        }
    )

    if len(result) != 1:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Organization not found")
    else:
        return OrganizationView(**result[0])


@app.post("/organization", status_code=201, response_model=OrganizationView)
def create_organization(body:OrganizationBody, current_user:Users=Depends(get_current_user)):
    """ Every organization is also a payee, so both rows go in together. """
    name = body.OrganizationName.strip().upper()  # every organization in the ledger is in capitals
    if not name or len(name) > 200:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Organization name must be 1 to 200 characters")

    parameters = {"idUsers": current_user.idUsers, "idOrganization": uuid4(), "OrganizationName": name, "Mcc": (body.Mcc or "").strip() or None}
    try:
        with get_connection("ldr") as conn:
            conn.execute(text("""
                INSERT INTO [usr].[Organization] ([idUsers], [idOrganization], [OrganizationName], [Mcc])
                VALUES (:idUsers, :idOrganization, :OrganizationName, :Mcc)
            """), parameters)
            conn.execute(text("""
                INSERT INTO [usr].[Payee] ([idUsers], [idPayee], [PayeeType])
                VALUES (:idUsers, :idOrganization, 'ORGANIZATION')
            """), parameters)
    except IntegrityError as e:
        if "UQ_Organization_idUsers_OrganizationName" in str(e.orig):
            raise HTTPException(status.HTTP_409_CONFLICT, f"An organization named “{name}” already exists")
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"The database rejected the organization: {e.orig}")

    return get_organization(parameters["idOrganization"], current_user)
