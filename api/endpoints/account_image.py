from ._imports import *


@app.post("/account/image", status_code=201)
async def upload_account_image(file:UploadFile, current_user:Users=Depends(get_current_user)):
    """ Uploads an image and allows it as an account image, so it can be picked straight away. """
    # Imported here because importing it at the top would register the /file routes under this
    # module, which the startup check in endpoints/__init__.py rejects. By now it's already loaded.
    from .file_upload import upload_file
    idFile = await upload_file(file, current_user)
    exec(
        statement="""
            UPDATE [usr].[File]
            SET [AllowAccountImage] = 1
            WHERE [idUsers] = :idUsers AND [idFile] = :idFile
        """,
        database="ldr",
        parameters={"idUsers": current_user.idUsers, "idFile": idFile}
    )
    return {"idFile": idFile}
