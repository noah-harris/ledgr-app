from ._imports import *

@app.get("/mccs", status_code=200, response_model=list[MerchantCategoryCode])
@catch("Failed to get merchant category codes")
def get_mccs(current_user:Users=Depends(get_current_user)):
    result = exec(
        statement="""
            SELECT *
            FROM [dim].[MerchantCategoryCode]
            ORDER BY [Mcc]
        """,
        database="ldr"
    )
    return [MerchantCategoryCode(**row) for row in result]
