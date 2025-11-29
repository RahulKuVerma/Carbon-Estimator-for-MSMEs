// Global state
let results = null;
let historicalData = [];
let mlPrediction = null;

// Emission factors (kg CO2e per unit)
const emissionFactors = {
    electricity: 0.82,
    naturalGas: 2.03,
    diesel: 2.68,
    petrol: 2.31,
    coal: 2.42,
    water: 0.344,
    waste: 0.45
};

// Industry benchmarks (tons CO2e per employee per year)
const industryBenchmarks = {
    manufacturing: 8.5,
    textile: 12.3,
    food: 6.8,
    chemical: 15.2,
    electronics: 5.4,
    automotive: 11.7
};

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
});

function setupEventListeners() {
    // Tab switching
    document.querySelectorAll('.tab').forEach(tab => {
        tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });

    // Calculate button
    document.getElementById('calculateBtn').addEventListener('click', calculateEmissions);

    // Export button
    document.getElementById('exportBtn').addEventListener('click', exportToExcel);

    // Import file
    document.getElementById('importFile').addEventListener('change', importFromExcel);
}

function switchTab(tabName) {
    // Update tabs
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');

    // Update panels
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    document.getElementById(`${tabName}-tab`).classList.add('active');
}

function getFormData() {
    return {
        factoryName: document.getElementById('factoryName').value,
        industry: document.getElementById('industry').value,
        employees: document.getElementById('employees').value,
        production: document.getElementById('production').value,
        electricity: document.getElementById('electricity').value,
        naturalGas: document.getElementById('naturalGas').value,
        diesel: document.getElementById('diesel').value,
        petrol: document.getElementById('petrol').value,
        coal: document.getElementById('coal').value,
        water: document.getElementById('water').value,
        waste: document.getElementById('waste').value
    };
}

function calculateEmissions() {
    const data = getFormData();
    
    // Validate
    if (!data.factoryName || !data.employees || !data.production) {
        alert('Please fill in factory name, employees, and production units');
        return;
    }

    let totalEmissions = 0;
    const breakdown = {};

    // Calculate emissions for each source
    ['electricity', 'naturalGas', 'diesel', 'petrol', 'coal', 'water', 'waste'].forEach(source => {
        const value = parseFloat(data[source]) || 0;
        const emissions = value * emissionFactors[source];
        breakdown[source] = emissions;
        totalEmissions += emissions;
    });

    const monthlyEmissions = totalEmissions;
    const annualEmissions = totalEmissions * 12;
    const annualEmissionsTons = annualEmissions / 1000;

    const employees = parseInt(data.employees) || 1;
    const production = parseFloat(data.production) || 1;
    const perEmployee = annualEmissionsTons / employees;
    const perUnit = monthlyEmissions / production;

    const benchmark = industryBenchmarks[data.industry];
    const percentageDiff = ((perEmployee - benchmark) / benchmark) * 100;

    results = {
        monthlyEmissions,
        annualEmissions,
        annualEmissionsTons,
        breakdown,
        perEmployee,
        perUnit,
        benchmark,
        percentageDiff,
        timestamp: new Date().toISOString()
    };

    // Add to historical data
    historicalData.push({
        date: new Date().toLocaleDateString(),
        emissions: monthlyEmissions,
        factoryName: data.factoryName,
        industry: data.industry,
        employees: data.employees
    });

    // ML prediction
    if (historicalData.length >= 3) {
        predictFutureEmissions();
    }

    // Show results
    displayResults(data);
    document.getElementById('exportBtn').style.display = 'block';
    switchTab('results');
}

function predictFutureEmissions() {
    const n = Math.min(historicalData.length, 12);
    const recentData = historicalData.slice(-n);
    
    let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
    
    recentData.forEach((point, i) => {
        sumX += i;
        sumY += point.emissions;
        sumXY += i * point.emissions;
        sumX2 += i * i;
    });

    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;
    
    const nextMonthPrediction = slope * n + intercept;
    const trend = slope > 0 ? 'increasing' : 'decreasing';
    const changePercent = Math.abs((slope / (sumY / n)) * 100);

    mlPrediction = {
        nextMonth: nextMonthPrediction,
        trend,
        changePercent: changePercent.toFixed(1)
    };
}

function displayResults(data) {
    const resultsContent = document.getElementById('resultsContent');
    
    resultsContent.innerHTML = `
        <!-- Metric Cards -->
        <div class="metric-cards">
            <div class="metric-card metric-card-blue">
                <div class="metric-label">Monthly Emissions</div>
                <div class="metric-value">${results.monthlyEmissions.toFixed(1)}</div>
                <div class="metric-unit">kg CO2e</div>
            </div>
            <div class="metric-card metric-card-green">
                <div class="metric-label">Annual Emissions</div>
                <div class="metric-value">${results.annualEmissionsTons.toFixed(1)}</div>
                <div class="metric-unit">tons CO2e</div>
            </div>
            <div class="metric-card metric-card-purple">
                <div class="metric-label">Per Employee</div>
                <div class="metric-value">${results.perEmployee.toFixed(1)}</div>
                <div class="metric-unit">tons/year</div>
            </div>
        </div>

        <!-- Benchmark Comparison -->
        <div class="result-box">
            <h3>Industry Benchmark Comparison</h3>
            <div class="progress-item">
                <div class="progress-header">
                    <span>Your Performance</span>
                    <span><strong>${results.perEmployee.toFixed(1)} tons/employee/year</strong></span>
                </div>
                <div class="progress-bar">
                    <div class="progress-fill progress-fill-blue" style="width: ${Math.min((results.perEmployee / (results.benchmark * 2)) * 100, 100)}%"></div>
                </div>
            </div>
            <div class="alert ${results.percentageDiff > 0 ? 'alert-warning' : 'alert-success'}">
                <span>${Math.abs(results.percentageDiff).toFixed(1)}% ${results.percentageDiff > 0 ? 'above' : 'below'} industry average (${results.benchmark} tons/employee/year)</span>
            </div>
        </div>

        <!-- Emissions Breakdown -->
        <div class="result-box">
            <h3>Emissions Breakdown</h3>
            ${Object.entries(results.breakdown)
                .sort((a, b) => b[1] - a[1])
                .map(([source, emissions]) => {
                    const percentage = (emissions / results.monthlyEmissions) * 100;
                    return `
                        <div class="breakdown-item">
                            <div class="progress-header">
                                <span style="text-transform: capitalize;">${source.replace(/([A-Z])/g, ' $1')}</span>
                                <span><strong>${emissions.toFixed(1)} kg (${percentage.toFixed(1)}%)</strong></span>
                            </div>
                            <div class="breakdown-bar">
                                <div class="progress-fill" style="width: ${percentage}%"></div>
                            </div>
                        </div>
                    `;
                }).join('')}
        </div>

        <!-- Recommendations -->
        ${getRecommendationsHTML()}
    `;

    // Update trends tab
    displayTrends();
}

function getRecommendationsHTML() {
    const recommendations = [];
    const breakdown = results.breakdown;
    const total = results.monthlyEmissions;

    const sorted = Object.entries(breakdown).sort((a, b) => b[1] - a[1]);
    
    sorted.forEach(([source, emissions], index) => {
        const percentage = (emissions / total) * 100;
        if (percentage > 20 && index < 3) {
            switch(source) {
                case 'electricity':
                    recommendations.push({
                        source: 'Electricity',
                        impact: 'High',
                        actions: ['Install solar panels', 'Switch to LED lighting', 'Optimize equipment runtime', 'Conduct energy audit']
                    });
                    break;
                case 'diesel':
                    recommendations.push({
                        source: 'Diesel',
                        impact: 'High',
                        actions: ['Switch to electric vehicles', 'Optimize logistics routes', 'Consider biodiesel blend', 'Implement vehicle pooling']
                    });
                    break;
                case 'naturalGas':
                    recommendations.push({
                        source: 'Natural Gas',
                        impact: 'High',
                        actions: ['Improve insulation', 'Upgrade to efficient boilers', 'Recover waste heat', 'Install smart controls']
                    });
                    break;
                case 'coal':
                    recommendations.push({
                        source: 'Coal',
                        impact: 'Critical',
                        actions: ['Phase out coal usage urgently', 'Switch to cleaner fuels', 'Electrify processes', 'Invest in renewable energy']
                    });
                    break;
            }
        }
    });

    if (results.percentageDiff > 20) {
        recommendations.push({
            source: 'Overall Performance',
            impact: 'High',
            actions: ['Set emission reduction targets', 'Implement ISO 14001', 'Train staff on sustainability', 'Monitor monthly progress']
        });
    }

    if (recommendations.length === 0) {
        return '';
    }

    return `
        <div class="recommendations">
            <h3>🎯 Reduction Recommendations</h3>
            ${recommendations.map(rec => `
                <div class="recommendation-card">
                    <div class="recommendation-header">
                        <span class="recommendation-source">${rec.source}</span>
                        <span class="impact-badge ${rec.impact === 'Critical' ? 'impact-critical' : 'impact-high'}">
                            ${rec.impact} Impact
                        </span>
                    </div>
                    <ul class="recommendation-actions">
                        ${rec.actions.map(action => `<li>• ${action}</li>`).join('')}
                    </ul>
                </div>
            `).join('')}
        </div>
    `;
}

function displayTrends() {
    const trendsContent = document.getElementById('trendsContent');
    
    if (historicalData.length === 0) {
        trendsContent.innerHTML = `
            <div class="empty-state">
                <svg class="icon-xlarge" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <line x1="18" y1="20" x2="18" y2="10"></line>
                    <line x1="12" y1="20" x2="12" y2="4"></line>
                    <line x1="6" y1="20" x2="6" y2="14"></line>
                </svg>
                <p>Calculate emissions multiple times to see trends and predictions</p>
            </div>
        `;
        return;
    }

    const maxEmissions = Math.max(...historicalData.map(h => h.emissions));

    trendsContent.innerHTML = `
        <div class="result-box">
            <h3>Emission Trends</h3>
            ${historicalData.map(data => `
                <div class="historical-item">
                    <div class="historical-date">${data.date}</div>
                    <div class="historical-bar-container">
                        <div class="historical-bar" style="width: ${(data.emissions / maxEmissions) * 100}%"></div>
                    </div>
                    <div class="historical-value">${data.emissions.toFixed(1)} kg</div>
                </div>
            `).join('')}
        </div>

        ${mlPrediction ? `
            <div class="prediction-box">
                <h3>🔮 ML-Based Prediction</h3>
                <div class="prediction-cards">
                    <div class="prediction-card">
                        <div class="prediction-label">Next Month Forecast</div>
                        <div class="prediction-value" style="color: #9c27b0;">
                            ${mlPrediction.nextMonth.toFixed(1)} kg
                        </div>
                    </div>
                    <div class="prediction-card">
                        <div class="prediction-label">Trend Direction</div>
                        <div class="prediction-value" style="color: ${mlPrediction.trend === 'increasing' ? '#f44336' : '#4caf50'};">
                            ${mlPrediction.trend === 'increasing' ? '↑' : '↓'} ${mlPrediction.trend}
                        </div>
                    </div>
                    <div class="prediction-card">
                        <div class="prediction-label">Change Rate</div>
                        <div class="prediction-value" style="color: #2196f3;">
                            ${mlPrediction.changePercent}%
                        </div>
                    </div>
                </div>
                <p class="prediction-note">
                    Based on linear regression analysis of your historical data. Update monthly for improved accuracy.
                </p>
            </div>
        ` : ''}
    `;
}

function exportToExcel() {
    if (!results) return;

    const data = getFormData();
    const wb = XLSX.utils.book_new();

    // Summary sheet
    const summaryData = [
        ['MSME Carbon Footprint Report'],
        [''],
        ['Factory Information'],
        ['Factory Name', data.factoryName],
        ['Industry', data.industry],
        ['Employees', data.employees],
        ['Monthly Production', data.production],
        [''],
        ['Emission Summary'],
        ['Monthly Emissions (kg CO2e)', results.monthlyEmissions.toFixed(2)],
        ['Annual Emissions (kg CO2e)', results.annualEmissions.toFixed(2)],
        ['Annual Emissions (tons CO2e)', results.annualEmissionsTons.toFixed(2)],
        ['Per Employee (tons/year)', results.perEmployee.toFixed(2)],
        ['Per Unit (kg/unit)', results.perUnit.toFixed(2)],
        [''],
        ['Industry Benchmark Comparison'],
        ['Your Performance (tons/employee/year)', results.perEmployee.toFixed(2)],
        ['Industry Average (tons/employee/year)', results.benchmark],
        ['Difference (%)', results.percentageDiff.toFixed(1)]
    ];

    const ws1 = XLSX.utils.aoa_to_sheet(summaryData);

    // Breakdown sheet
    const breakdownData = [
        ['Source', 'Input Value', 'Unit', 'Emissions (kg CO2e)', 'Percentage'],
        ['Electricity', data.electricity, 'kWh', results.breakdown.electricity.toFixed(2), ((results.breakdown.electricity / results.monthlyEmissions) * 100).toFixed(1) + '%'],
        ['Natural Gas', data.naturalGas, 'm3', results.breakdown.naturalGas.toFixed(2), ((results.breakdown.naturalGas / results.monthlyEmissions) * 100).toFixed(1) + '%'],
        ['Diesel', data.diesel, 'liters', results.breakdown.diesel.toFixed(2), ((results.breakdown.diesel / results.monthlyEmissions) * 100).toFixed(1) + '%'],
        ['Petrol', data.petrol, 'liters', results.breakdown.petrol.toFixed(2), ((results.breakdown.petrol / results.monthlyEmissions) * 100).toFixed(1) + '%'],
        ['Coal', data.coal, 'kg', results.breakdown.coal.toFixed(2), ((results.breakdown.coal / results.monthlyEmissions) * 100).toFixed(1) + '%'],
        ['Water', data.water, 'm3', results.breakdown.water.toFixed(2), ((results.breakdown.water / results.monthlyEmissions) * 100).toFixed(1) + '%'],
        ['Waste', data.waste, 'kg', results.breakdown.waste.toFixed(2), ((results.breakdown.waste / results.monthlyEmissions) * 100).toFixed(1) + '%']
    ];

    const ws2 = XLSX.utils.aoa_to_sheet(breakdownData);

    // Historical data sheet
    if (historicalData.length > 0) {
        const historicalSheet = [
            ['Date', 'Emissions (kg CO2e)', 'Factory Name', 'Industry', 'Employees'],
            ...historicalData.map(h => [
                h.date,
                h.emissions.toFixed(2),
                h.factoryName,
                h.industry,
                h.employees
            ])
        ];
        const ws3 = XLSX.utils.aoa_to_sheet(historicalSheet);
        XLSX.utils.book_append_sheet(wb, ws3, 'Historical Data');
    }

    XLSX.utils.book_append_sheet(wb, ws1, 'Summary');
    XLSX.utils.book_append_sheet(wb, ws2, 'Breakdown');

    XLSX.writeFile(wb, `Carbon_Report_${data.factoryName || 'MSME'}_${new Date().toISOString().split('T')[0]}.xlsx`);
}

function importFromExcel(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
        try {
            const data = evt.target.result;
            const workbook = XLSX.read(data, { type: 'binary' });
            const sheetName = workbook.SheetNames[0];
            const sheet = workbook.Sheets[sheetName];
            const jsonData = XLSX.utils.sheet_to_json(sheet, { header: 1 });

            const imported = {};
            jsonData.forEach(row => {
                if (row[0] && row[1]) {
                    const key = row[0].toLowerCase().replace(/\s+/g, '');
                    imported[key] = row[1];
                }
            });

            // Map imported data to form fields
            if (imported.electricity) document.getElementById('electricity').value = imported.electricity;
            if (imported.naturalgas) document.getElementById('naturalGas').value = imported.naturalgas;
            if (imported.diesel) document.getElementById('diesel').value = imported.diesel;
            if (imported.petrol) document.getElementById('petrol').value = imported.petrol;
            if (imported.coal) document.getElementById('coal').value = imported.coal;
            if (imported.water) document.getElementById('water').value = imported.water;
            if (imported.waste) document.getElementById('waste').value = imported.waste;

            alert('Data imported successfully! Please review and calculate.');
        } catch (error) {
            alert('Error importing file. Please check the file format.');
        }
    };
    reader.readAsBinaryString(file);
}