from ._imports import *

@app.get("/transaction/types", status_code=200, response_model=list[TransactionType])
@catch("Failed to get transaction types")
def get_transaction_types(current_user:Users=Depends(get_current_user)):
    result = exec(
        statement="""
            SELECT *
            FROM [enum].[TransactionType]
            ORDER BY [TransactionTypeName]
        """,
        database="ldr"
    )
    return [TransactionType(**row) for row in result]
