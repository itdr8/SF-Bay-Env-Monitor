"""Rebuild the compact atlas from cached agency responses or fetch missing inputs."""

import air
import cari
import ceden
import cruise
import land
import manifest
import model_forecast
import places
import satellite
import verify
import water

if __name__ == "__main__":
    air.aggregate()
    land.counties()
    land.tracts()
    land.sites(False)
    land.sites(True)
    ceden.geography()
    ceden.extract()
    cruise.main()
    water.main()
    satellite.main()
    places.places()
    places.imagery()
    cari.main()
    model_forecast.main()
    manifest.main()
    verify.validate()
    verify.audit()
