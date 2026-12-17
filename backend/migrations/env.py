from alembic import context

from database import engine
from models import Base


def migrate(connection=None):
    options = (
        dict(connection=connection)
        if connection is not None
        else dict(url=engine.url, literal_binds=True)
    )
    context.configure(target_metadata=Base.metadata, **options)
    with context.begin_transaction():
        context.run_migrations()


if context.is_offline_mode():
    migrate()
else:
    with engine.connect() as connection:
        migrate(connection)
    engine.dispose()
