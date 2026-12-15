"""Build the dashboard's Plotly figures and browser filter records from local snapshots."""
import csv
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

import plotly.graph_objects as go
from plotly.utils import PlotlyJSONEncoder

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
OUT = ROOT / ".atlas-build"
PALETTE = json.loads((ROOT / "app" / "palette.json").read_text(encoding="utf-8"))
ACCENT, STANDARD, FAST = PALETTE["accent"], PALETTE["standard"], PALETTE["fast"]
RAMP = PALETTE["ramp"]
NO_PORTS = PALETTE["noPorts"]
HOVER = "%{hovertext}<extra></extra>"


def csv_rows(name):
    with (DATA / name).open(encoding="utf-8", newline="") as source:
        return list(csv.DictReader(source))


def read(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def save(name, value):
    (OUT / name).write_text(json.dumps(value, cls=PlotlyJSONEncoder, separators=(",", ":")), encoding="utf-8")


def project(lon, lat):
    return round((lon + 125) * 40, 2), round((49.1 - lat) * 59, 2)


def polygon(feature):
    geo = feature["geometry"]
    polys = [geo["coordinates"]] if geo["type"] == "Polygon" else geo["coordinates"]
    return "".join("M" + "L".join(f"{x},{y}" for x,y in (project(*p) for p in ring)) + "Z"
                   for poly in polys for ring in poly)


def figure(traces, **layout):
    fig = go.Figure(traces)
    fig.update_layout(template="none", font=dict(family="Satoshi, Segoe UI, sans-serif", size=13, color="#43544b"),
                      paper_bgcolor="rgba(0,0,0,0)", plot_bgcolor="rgba(0,0,0,0)", showlegend=False,
                      margin=dict(l=8,r=15,t=14,b=12), hoverlabel=dict(bgcolor="#182744",font_color="white"),
                      xaxis=dict(automargin=True, fixedrange=True, gridcolor="#dfe7db", zeroline=False),
                      yaxis=dict(automargin=True, fixedrange=True, gridcolor="#dfe7db", zeroline=False))
    fig.update_layout(**layout)
    return fig.to_plotly_json()


def line(x, y, title, years=False, percent=False):
    trace = go.Scatter(x=x, y=y, mode="lines+markers" if years else "lines", connectgaps=False,
                       line=dict(color=ACCENT, width=3), marker=dict(size=6), hovertemplate=HOVER)
    return figure([trace], hovermode="x", xaxis=dict(type="linear" if years else "date",
                  showspikes=True, spikemode="across", spikesnap="data", spikethickness=1,
                  spikecolor="#758078", tickformat="d" if years else "%b %Y", nticks=5),
                  yaxis=dict(title=title, rangemode="tozero", range=[0,100] if percent else None))


def bar(name, values, labels, color):
    return go.Bar(name=name,x=values,y=labels,orientation="h",marker_color=color,hovertemplate=HOVER)


def main():
    OUT.mkdir(exist_ok=True)
    fleet = [dict(county=r["county_fips"],year=int(r["model_year"]),make=r["make"],model=r["model"],
                  type=r["ev_type"],evs=int(r["registered_evs"]),reported=int(r["range_reported_evs"]),
                  meanRange=float(r["mean_reported_range_miles"]) if r["mean_reported_range_miles"] else None)
             for r in csv_rows("wa_county_fleet_breakdown.csv")]
    stations = [dict(county=r["county_fips"],network=r["ev_network"] or "Unknown network",level2=int(r["level2_ports"]),
                     fast=int(r["dc_fast_ports"]),missing=r["reported_port_counts_missing"]=="True")
                for r in csv_rows("wa_public_charging_stations.csv")]
    history = [dict(county=r["county_fips"],month=r["month_end"],bev=int(r["bev"]),phev=int(r["phev"]))
               for r in csv_rows("wa_county_ev_history.csv")]
    audit = read("validation.json")
    shortlist = read("wa_corridor_shortlist.json")
    features = sorted(read("wa_counties.geojson")["features"], key=lambda f:f["properties"]["county"])
    counties = [dict(id=f["properties"]["county_fips"],name=f["properties"]["county"]) for f in features]
    benchmark = audit["statewide_evs_per_level2_dc_fast_port"]
    save("dashboard.json",dict(counties=counties,fleet=fleet,stations=stations,history=history,shortlist=shortlist,
         benchmark=benchmark,dates=dict(ev=audit["ev_snapshot_date"],charging=audit["afdc_retrieved_date"])))
    counts = {r["county_fips"]:r for r in csv_rows("wa_county_ev_charging.csv")}
    shapes, xs, ys = [], [], []
    for county, feature in zip(counties,features):
        row = counts[county["id"]]
        plugs, evs = int(row["level2_dc_fast_ports"]),int(row["registered_evs"])
        shapes.append(go.layout.Shape(name=county["id"],type="path",layer="below",path=polygon(feature),fillrule="evenodd",
                      fillcolor=RAMP[min(4,int(evs/plugs/15))] if plugs else NO_PORTS,
                      line=dict(color="white",width=1)))
        xs.append(math.log10(1+plugs))
        ys.append(math.log10(1+evs))
    base_axis = dict(visible=False, fixedrange=True,automargin=False)
    maps = figure([], shapes=shapes, margin=dict(l=0,r=0,t=0,b=0),xaxis=dict(**base_axis,range=[-8,337]),
                  yaxis=dict(**base_axis,range=[215,-10]),plot_bgcolor=PALETTE["mapCanvas"])
    # A transparent anchor keeps Cartesian axes available even when the map has only shapes.
    maps["data"] = [go.Scatter(x=[0],y=[0],mode="markers",marker_opacity=0,hoverinfo="skip").to_plotly_json()]
    figures = {"countyMap":maps}
    routes = {}
    for c in shortlist["candidates"]:
        pts = [project(*p) for p in c["coordinates"]]
        stops = [c["from"],c["to"]]
        ends = [project(*s["coordinates"]) for s in stops]
        route = go.Scatter(x=[p[0] for p in pts],y=[p[1] for p in pts],mode="lines",line=dict(color=ACCENT,width=3),
                           hovertext=f'{c["route"]} · {c["gapMiles"]} miles',hovertemplate=HOVER)
        endpoints = go.Scatter(x=[p[0] for p in ends],y=[p[1] for p in ends],mode="markers+text",
                     marker=dict(color="white",size=9,line=dict(color=ACCENT,width=2)),
                     text=[s["city"] for s in stops],textposition=["top center","bottom center"],
                     hovertext=[s["name"] for s in stops],hovertemplate=HOVER)
        routes[c["countyId"]] = dict(data=[route.to_plotly_json(),endpoints.to_plotly_json()],
            bounds=[min(x for x,y in pts+ends),min(y for x,y in pts+ends),max(x for x,y in pts+ends),max(y for x,y in pts+ends)])
    ticks = [0,10,100,1000,10000,100000]
    axis = dict(tickvals=[math.log10(1+t) for t in ticks], ticktext=[f"{t:,}" for t in ticks],rangemode="tozero")
    ref = [i*max(xs)/70 for i in range(71)]
    figures["scatter"] = figure([go.Scatter(x=ref,y=[math.log10(1+benchmark*(10**v-1)) for v in ref],
        mode="lines",line=dict(dash="dot",color="#758078"),hoverinfo="skip"),go.Scatter(x=xs,y=ys,
        mode="markers",marker=dict(size=10,color=ACCENT,line=dict(color="white",width=1)),hovertemplate=HOVER)],
        xaxis=dict(**axis,title="Public plugs"),yaxis=dict(**axis,title="Registered EVs"))
    months = defaultdict(lambda:[0,0])
    for r in history:
        months[r["month"]][0] += r["bev"]
        months[r["month"]][1] += r["phev"]
    dates = sorted(months)
    figures["history"] = line(dates,[sum(months[m]) for m in dates],"Registered vehicles")
    figures["mix"] = line(dates,[100*months[m][0]/sum(months[m]) if sum(months[m]) else None for m in dates],"Fully electric (%)",percent=True)
    makes = Counter()
    ranges = defaultdict(lambda:[0,0])
    years = defaultdict(lambda:[0,0])
    for r in fleet:
        makes[r["make"]] += r["evs"]
        if r["type"]=="BEV" and r["meanRange"] and r["reported"]:
            for g in (ranges[r["make"]],years[r["year"]]):
                g[0] += r["reported"]
                g[1] += r["meanRange"]*r["reported"]
    brandnames = sorted(ranges,key=lambda k:(-ranges[k][0],k))[:5]
    brandnames.sort(key=lambda k:-ranges[k][1]/ranges[k][0])
    ranks = makes.most_common(5)
    cat = dict(type="category",autorange="reversed",showgrid=False)
    figures["ranking"] = figure([bar("EVs",[v for k,v in ranks],[k for k,v in ranks],ACCENT)],yaxis=cat,xaxis_title="Registered vehicles")
    figures["rangeBrand"] = figure([go.Scatter(x=[ranges[k][1]/ranges[k][0] for k in brandnames],y=brandnames,
         mode="markers",marker=dict(size=11,color=ACCENT),hovertemplate=HOVER)],yaxis=cat,xaxis=dict(title="Average reported miles",rangemode="tozero"))
    modelyears = list(range(min(years),max(years)+1))
    figures["rangeYear"] = line(modelyears,[years[k][1]/years[k][0] if years[k][0] else None for k in modelyears],"Average reported miles",years=True)
    nets = defaultdict(lambda:[0,0])
    for s in stations:
        if s["county"] in counts:
            nets[s["network"]][0] += s["level2"]
            nets[s["network"]][1] += s["fast"]
    names = sorted(nets,key=lambda k:-sum(nets[k]))[:5]
    figures["networks"] = figure([bar("Standard",[nets[k][0] for k in names],names,STANDARD),
        bar("Fast",[nets[k][1] for k in names],names,FAST)],barmode="stack",yaxis=cat,xaxis_title="Public plugs")
    figures["speed"] = figure([bar(label,[sum(n[i] for n in nets.values())],["Public plugs"],color)
        for i,label,color in [(0,"Standard",STANDARD),(1,"Fast",FAST)]],barmode="stack",
        xaxis=dict(visible=False),yaxis=dict(visible=False),margin=dict(l=0,r=0,t=4,b=4))
    save("figures.json",dict(figures=figures,routes=routes,colors=RAMP,noPorts=NO_PORTS))


if __name__ == "__main__":
    main()
