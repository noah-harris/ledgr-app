from ._imports import *
from sqlalchemy import text

@app.get("/account", status_code=200, response_model=AccountView)
@catch("Failed to get account")
def get_account(idAccount:UUID, current_user:Users=Depends(get_current_user)):
    result = exec(
        statement="""
            SELECT *
            FROM [usr].[v_Account]
            WHERE 1=1 
                AND [idUsers] = :user_id
                AND [idAccount] = :idAccount
        """,
        database="ldr",
        parameters={
            "user_id": current_user.idUsers,
            "idAccount": idAccount
        }
    )
    
    if len(result) != 1:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Account not found")
    else:
        return AccountView(**result[0])


# Open accounts in the ledger all end on this date
OPEN_ACCOUNT_END = datetime(2050, 12, 31, 23, 59, 59)


@app.post("/account", status_code=201, response_model=AccountView)
def create_account(body:AccountBody, current_user:Users=Depends(get_current_user)):
    name = body.AccountName.strip()
    if not name or len(name) > 200:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Account name must be 1 to 200 characters")

    if body.idImage is not None:
        image = exec(
            statement="""
                SELECT 1 FROM [usr].[File]
                WHERE [idUsers] = :idUsers AND [idFile] = :idFile AND [AllowAccountImage] = 1
            """,
            database="ldr",
            parameters={"idUsers": current_user.idUsers, "idFile": body.idImage}
        )
        if not image:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "That image isn't allowed as an account image")

    id_account = uuid4()
    parameters = {
        "idUsers": current_user.idUsers,
        "idAccount": id_account,
        "idAccountSubType": body.idAccountSubType,
        "idOrganization": body.idOrganization,
        "idCurrency": body.idCurrency,
        "idImage": body.idImage,
        "AccountName": name,
        "StartDate": datetime.combine(body.StartDate, datetime.min.time()),
        "EndDate": OPEN_ACCOUNT_END,
        "LoginPage": (body.LoginPage or "").strip() or None,
    }
    try:
        # Every account is also a payee (for transfers), so both rows go in together
        with get_connection("ldr") as conn:
            conn.execute(text("""
                INSERT INTO [usr].[Account] ([idUsers], [idAccount], [idAccountSubType], [idOrganization], [idCurrency], [idImage], [AccountName], [StartDate], [EndDate], [LoginPage])
                VALUES (:idUsers, :idAccount, :idAccountSubType, :idOrganization, :idCurrency, :idImage, :AccountName, :StartDate, :EndDate, :LoginPage)
            """), parameters)
            conn.execute(text("""
                INSERT INTO [usr].[Payee] ([idUsers], [idPayee], [PayeeType])
                VALUES (:idUsers, :idAccount, 'ACCOUNT')
            """), parameters)
    except IntegrityError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"The database rejected the account: {e.orig}")

    return get_account(id_account, current_user)
