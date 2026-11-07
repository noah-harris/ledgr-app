from ._imports import *
from datetime import time
from sqlalchemy import text


def check_values(body:StatementLoaderSave):
    """ Everything the tables would reject or quietly round, reported in the loader's terms. """
    problems = []
    if body.StartDate > body.EndDate:
        problems.append("Start date is after End date")
    if body.StartBalance + sum(t.Amount for t in body.Transactions) != body.EndBalance:
        problems.append("Start balance plus transactions doesn't equal End balance")
    for row, t in enumerate(body.Transactions, start=1):
        if t.Amount == 0 or t.Amount != round(t.Amount, 2):
            problems.append(f"Row {row}: Amount must be non-zero with at most 2 decimals")
        if t.TransactionDate > t.PostDate:
            problems.append(f"Row {row}: TransactionDate is after PostDate")
        if not t.StatementText.strip() or len(t.StatementText.strip()) > 200:
            problems.append(f"Row {row}: Description must be 1 to 200 characters")
    if problems:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "; ".join(problems[:5]))


def check_target(conn, parameters:dict):
    """ The account and file must be the user's, and this statement must not already be in the ledger. """
    account = conn.execute(text("""
        SELECT 1 FROM [usr].[Account] WHERE [idUsers] = :idUsers AND [idAccount] = :idAccount
    """), parameters).first()
    if account is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such account")

    file = conn.execute(text("""
        SELECT [AllowStatementImage] FROM [usr].[File] WHERE [idUsers] = :idUsers AND [idFile] = :idFile
    """), parameters).first()
    if file is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "File not found")
    if not file[0]:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That file isn't allowed as a statement image")

    used = conn.execute(text("""
        SELECT 1 FROM [usr].[Statement] WHERE [idUsers] = :idUsers AND [idImage] = :idFile
    """), parameters).first()
    if used is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "That file is already saved as a statement")

    overlap = conn.execute(text("""
        SELECT TOP 1 [StartDate], [EndDate]
        FROM [usr].[Statement]
        WHERE 1=1
            AND [idUsers] = :idUsers
            AND [idAccount] = :idAccount
            AND [StartDate] <= :EndDate
            AND [EndDate] >= :StartDate
    """), parameters).first()
    if overlap is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, f"That account already has a statement from {overlap[0]:%Y-%m-%d} to {overlap[1]:%Y-%m-%d}")


@app.post("/statement/loader/save", status_code=201)
def save_statement(body:StatementLoaderSave, current_user:Users=Depends(get_current_user)):
    """ Writes the statement and all of its transactions, or nothing. """
    check_values(body)

    id_statement = uuid4()
    parameters = {
        "idUsers": current_user.idUsers,
        "idAccount": body.idAccount,
        "idStatement": id_statement,
        "idFile": body.idFile,
        "StatementDate": body.StatementDate,
        # Every statement in the ledger covers whole days
        "StartDate": datetime.combine(body.StartDate, time.min),
        "EndDate": datetime.combine(body.EndDate, time(23, 59, 59)),
        "StartBalance": body.StartBalance,
        "EndBalance": body.EndBalance,
    }
    transactions = [{
        "idUsers": current_user.idUsers,
        "idAccount": body.idAccount,
        "idStatement": id_statement,
        "idTransaction": uuid4(),
        "idTransactionType": t.idTransactionType,
        "idPayee": t.idPayee,
        "TransactionDate": datetime.combine(t.TransactionDate, time.min),
        "PostDate": t.PostDate,
        "Amount": t.Amount,
        "StatementText": t.StatementText.strip(),
    } for t in body.Transactions]

    try:
        with get_connection("ldr") as conn:
            check_target(conn, parameters)
            conn.execute(text("""
                INSERT INTO [usr].[Statement] ([idUsers], [idAccount], [idStatement], [idImage], [StatementDate], [StartDate], [EndDate], [StartBalance], [EndBalance])
                VALUES (:idUsers, :idAccount, :idStatement, :idFile, :StatementDate, :StartDate, :EndDate, :StartBalance, :EndBalance)
            """), parameters)
            if transactions:
                conn.execute(text("""
                    INSERT INTO [usr].[Transaction] ([idUsers], [idAccount], [idStatement], [idTransaction], [idTransactionType], [idPayee], [TransactionDate], [PostDate], [Amount], [StatementText])
                    VALUES (:idUsers, :idAccount, :idStatement, :idTransaction, :idTransactionType, :idPayee, :TransactionDate, :PostDate, :Amount, :StatementText)
                """), transactions)
    except IntegrityError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"The database rejected the statement: {e.orig}")

    return {"idStatement": id_statement, "TotalTransactions": len(transactions)}
